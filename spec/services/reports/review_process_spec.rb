require "rails_helper"

RSpec.describe Reports::ReviewProcess do
  let(:range) { Reports::Range.parse("12_months") }
  let(:payload) { described_class.new(range: range).call }

  def figure(key)
    payload[:headline_figures].find { |row| row[:key] == key }
  end

  it "keeps in-flight applications out of outcome rates" do
    create(:permit_application, :newly_submitted)
    resolved = create(:permit_application, :resubmitted)
    resolved.update_column(:status, PermitApplication.statuses[:approved])

    expect(figure("queue")[:value]).to eq(1)
    expect(figure("revision_request_rate")[:value]).to eq("50.0%")
    expect(figure("mean_revision_rounds")[:value]).to eq(1.0)
    expect(figure("resubmission_success_rate")[:value]).to eq("100.0%")
  end

  it "counts decided submissions and leaves undecided and withdrawn ones out" do
    undecided = create(:permit_application, :newly_submitted)
    create(
      :revision_request,
      submission_version: undecided.submission_versions.first
    )
    undecided.update_column(:status, PermitApplication.statuses[:in_review])

    create(:permit_application, :revisions_requested)

    approved = create(:permit_application, :resubmitted)
    approved.update_column(:status, PermitApplication.statuses[:approved])

    withdrawn = create(:permit_application, :newly_submitted)
    withdrawn.update_column(:status, PermitApplication.statuses[:withdrawn])

    expect(figure("revision_request_rate")[:value]).to eq("66.7%")
  end

  it "counts each decided resubmission and each send-back already made" do
    create(:permit_application, :newly_submitted)

    sent_back_again = create(:permit_application, :resubmitted)
    sent_back_again.update_column(
      :status,
      PermitApplication.statuses[:revisions_requested]
    )

    approved = create(:permit_application, :resubmitted)
    approved.update_column(:status, PermitApplication.statuses[:approved])

    expect(figure("resubmission_success_rate")[:value]).to eq("50.0%")
    expect(figure("mean_revision_rounds")[:value]).to eq(1.5)
  end

  it "times each viewed submission and counts an unviewed one as excluded" do
    application = create(:permit_application, :newly_submitted)
    application.submission_versions.first.update!(
      created_at: 4.days.ago,
      viewed_at: 2.days.ago
    )
    create(
      :submission_version,
      permit_application: application,
      created_at: 1.day.ago
    )

    expect(figure("median_days_to_first_review")[:value]).to eq(2.0)
    expect(figure("excluded_timing")[:value]).to eq(1)
  end

  it "does not change the queue snapshot with the selected range" do
    application =
      create(:permit_application, :newly_submitted, created_at: 2.years.ago)
    application.submission_versions.update_all(created_at: 2.years.ago)

    short = described_class.new(range: Reports::Range.parse("3_months")).call
    expect(
      short[:headline_figures].find { |row| row[:key] == "queue" }[:value]
    ).to eq(1)
  end

  it "excludes applications missing review timing and states the start point" do
    create(:permit_application, :newly_submitted)

    expect(figure("excluded_timing")[:value]).to eq(1)
    expect(figure("excluded_timing")[:help_text]).to be_present
    expect(payload[:notes].map { |note| note[:key] }).to include(
      "timing_start",
      "aggregate_only"
    )
  end

  it "describes the revision request rate and does not name the viewed_at column" do
    expect(figure("revision_request_rate")[:help_text]).to include(
      "sent back rather than approved"
    )
    %w[median_days_to_first_review excluded_timing].each do |key|
      expect(figure(key)[:help_text]).not_to include("viewed_at")
    end
  end
end
