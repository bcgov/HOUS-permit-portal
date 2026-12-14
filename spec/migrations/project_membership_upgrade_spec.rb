# frozen_string_literal: true

require "rails_helper"
require Rails.root.join("db/migrate/20261103183000_create_project_memberships")
require Rails.root.join("db/migrate/20261112180000_create_project_grants")
require Rails.root.join(
          "db/migrate/20261117180000_backfill_submitter_collaborations"
        )
require Rails.root.join(
          "db/migrate/20261118120000_replace_submitter_with_membership"
        )

RSpec.describe "Project membership upgrade", type: :migration do
  let(:db) { ActiveRecord::Base.connection }
  let(:owner) { SecureRandom.uuid }
  let(:delegatee) { SecureRandom.uuid }
  let(:assignee) { SecureRandom.uuid }
  let(:project) { SecureRandom.uuid }
  let(:empty_project) { SecureRandom.uuid }
  let(:application) { SecureRandom.uuid }
  let(:without_contact) { SecureRandom.uuid }

  before do
    # The example transaction rolls back both the legacy schema and search path.
    db.execute <<~SQL
      CREATE SCHEMA membership_upgrade;
      SET LOCAL search_path TO membership_upgrade;
      CREATE TABLE users (id uuid PRIMARY KEY);
      CREATE TABLE permit_projects (id uuid PRIMARY KEY, owner_id uuid);
      CREATE TABLE permit_applications (
        id uuid PRIMARY KEY, permit_project_id uuid, submitter_id uuid REFERENCES users
      );
      CREATE INDEX index_permit_applications_on_submitter_id ON permit_applications (submitter_id);
      CREATE TABLE submission_versions (permit_application_id uuid);
      CREATE TABLE collaborators (
        id int PRIMARY KEY, user_id uuid, collaboratorable_type text,
        collaboratorable_id uuid, jurisdiction_id uuid
      );
      CREATE INDEX index_collaborators_on_collaboratorable ON collaborators (collaboratorable_type, collaboratorable_id);
      CREATE INDEX idx_on_collaboratorable_type_collaboratorable_id_aa1cca136d ON collaborators (collaboratorable_type, collaboratorable_id);
      CREATE TABLE permit_project_collaborations (collaborator_id int);
      CREATE TABLE permit_collaborations (
        permit_application_id uuid, collaborator_id int, collaboration_type int,
        collaborator_type int, assigned_requirement_block_id text, discarded_at timestamp
      );
      CREATE INDEX index_permit_collaborations_on_collaboration_type ON permit_collaborations (collaboration_type);
      CREATE INDEX index_permit_collaborations_on_unique_columns ON permit_collaborations (permit_application_id, collaborator_id);

      INSERT INTO users VALUES ('#{owner}'), ('#{delegatee}'), ('#{assignee}');
      INSERT INTO permit_projects VALUES ('#{project}', '#{owner}'), ('#{empty_project}', '#{owner}');
      INSERT INTO permit_applications VALUES ('#{application}', '#{project}', '#{owner}');
    SQL
    CreateProjectMemberships.new.migrate(:up)
    CreateProjectGrants.new.migrate(:up)
  end

  it "keeps owners Full and primary, scopes collaborator grants and links contacts by project" do
    db.execute <<~SQL
      INSERT INTO permit_applications VALUES ('#{without_contact}', '#{project}', NULL);
      INSERT INTO submission_versions VALUES ('#{application}');
      INSERT INTO collaborators (id, user_id, collaboratorable_type, collaboratorable_id) VALUES
        (1, '#{owner}', 'User', '#{owner}'),
        (2, '#{delegatee}', 'User', '#{owner}'),
        (3, '#{assignee}', 'User', '#{owner}');
      INSERT INTO permit_collaborations VALUES
        ('#{application}', 1, 0, 1, 'owner-block', NULL),
        ('#{application}', 2, 0, 0, NULL, NULL),
        ('#{application}', 3, 0, 1, 'assigned-block', NULL);
    SQL

    BackfillSubmitterCollaborations.new.up
    ReplaceSubmitterWithMembership.new.up

    memberships = db.select_rows(<<~SQL)
      SELECT permit_project_id, user_id, access, contact_designation FROM project_memberships
    SQL
    expect(memberships).to match_array(
      [
        [project, owner, 2, 1],
        [empty_project, owner, 2, 1],
        [project, delegatee, 0, 0],
        [project, assignee, 0, 0]
      ]
    )

    grants = db.select_rows(<<~SQL)
      SELECT m.user_id, g.permit_application_id, g.kind, g.requirement_block_id
      FROM project_grants g JOIN project_memberships m ON m.id = g.project_membership_id
    SQL
    expect(grants).to match_array(
      [
        [delegatee, application, 1, nil],
        [assignee, application, 0, "assigned-block"]
      ]
    )

    contacts = db.select_rows(<<~SQL)
      SELECT a.id, m.permit_project_id, m.user_id
      FROM permit_applications a LEFT JOIN project_memberships m ON m.id = a.submitter_membership_id
    SQL
    expect(contacts).to match_array(
      [[application, project, owner], [without_contact, nil, nil]]
    )
    expect(
      db.select_value("SELECT submitted_by_id FROM submission_versions")
    ).to eq(owner)
    expect(db.column_exists?(:permit_applications, :submitter_id)).to be(false)
  end

  it "stops before dropping a submitter with no matching project membership" do
    db.execute "UPDATE permit_applications SET permit_project_id = NULL"
    BackfillSubmitterCollaborations.new.up

    expect { ReplaceSubmitterWithMembership.new.up }.to raise_error(
      /Cannot drop submitter_id: 1 /
    )
    expect(
      db.select_value("SELECT submitter_id FROM permit_applications")
    ).to eq(owner)
  end
end
