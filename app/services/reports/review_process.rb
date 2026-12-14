module Reports
  class ReviewProcess < Base
    IN_FLIGHT_STATUSES = %w[newly_submitted resubmitted in_review].freeze
    RESOLVED_STATUSES = %w[approved issued withdrawn].freeze
    SUCCESS_STATUSES = %w[approved issued].freeze

    def headline_figures
      [
        figure(
          "queue",
          queue_count,
          help_overrides: {
            as_of: Time.current.strftime("%Y-%m-%d %H:%M")
          }
        ),
        figure(
          "revision_request_rate",
          percent_value(revision_sent_back_count, revision_decided_count)
        ),
        figure("mean_revision_rounds", mean_revision_rounds),
        figure(
          "resubmission_success_rate",
          percent_value(resubmission_success_count, decided_resubmission_count)
        ),
        figure(
          "withdrawal_rate",
          percent_value(withdrawn_count, resolved_ids.length)
        ),
        figure("median_days_to_first_review", median_days_to_first_review),
        figure("median_days_to_resolution", median_days_to_resolution),
        figure(
          "excluded_timing",
          excluded_timing_count,
          help_overrides: {
            start_date: timing_start_label
          }
        )
      ]
    end

    def charts
      [
        chart(
          "outcomes",
          "bar",
          x_key: "outcome",
          series: [
            {
              key: "count",
              label: I18n.t("reports.review_process.series.applications")
            }
          ],
          data: outcome_rows,
          record_count: resolved_ids.length
        )
      ]
    end

    def tables
      [table("outcomes", [column("outcome"), column("count")], outcome_rows)]
    end

    def notes
      [
        note("aggregate_only", "definition"),
        note("in_flight_excluded", "definition"),
        note("queue_independent", "definition"),
        note("timing_start", "definition"),
        note("timing_exclusions", "definition")
      ]
    end

    def empty?
      submitted_in_range.none? && queue_count.zero?
    end

    private

    def column(key)
      { key: key, label: I18n.t("reports.review_process.columns.#{key}") }
    end

    def queue_count
      @queue_count ||= live_applications.where(status: IN_FLIGHT_STATUSES).count
    end

    def resolved_ids
      @resolved_ids ||=
        submitted_in_range.where(status: RESOLVED_STATUSES).pluck(:id)
    end

    def submitted_ids
      @submitted_ids ||= submitted_in_range.pluck(:id)
    end

    def submission_counts
      @submission_counts ||=
        SubmissionVersion
          .where(permit_application_id: submitted_ids)
          .group(:permit_application_id)
          .count
    end

    # ponytail: every version but the latest counts as sent back, because a later
    # version is only created by resubmitting after a revision request. If a
    # submission version can be added another way, record the decision on the version.
    def submission_decisions
      @submission_decisions ||=
        submitted_ids.map do |id|
          versions = submission_counts[id].to_i
          status = status_by_id[id]
          prior = [versions - 1, 0].max
          latest_sent_back = status == "revisions_requested"
          latest_approved = SUCCESS_STATUSES.include?(status)
          latest_decided = latest_sent_back || latest_approved
          {
            sent_back: prior + (latest_sent_back ? 1 : 0),
            decided: prior + (latest_decided ? 1 : 0),
            decided_resubmissions:
              decided_resubmissions(versions, latest_decided),
            successful_resubmissions: (versions > 1 && latest_approved ? 1 : 0)
          }
        end
    end

    def decided_resubmissions(versions, latest_decided)
      return 0 if versions <= 1

      latest_decided ? versions - 1 : versions - 2
    end

    def revision_sent_back_count
      submission_decisions.sum { |row| row[:sent_back] }
    end

    def revision_decided_count
      submission_decisions.sum { |row| row[:decided] }
    end

    def mean_revision_rounds
      rows = submission_decisions.select { |row| row[:decided].positive? }
      return nil if rows.empty?

      (rows.sum { |row| row[:sent_back] }.to_f / rows.length).round(1)
    end

    def resubmission_success_count
      submission_decisions.sum { |row| row[:successful_resubmissions] }
    end

    def decided_resubmission_count
      submission_decisions.sum { |row| row[:decided_resubmissions] }
    end

    def status_by_id
      @status_by_id ||=
        submitted_in_range
          .pluck(:id, :status)
          .to_h
          .transform_values { |status| status_name(status) }
    end

    def status_name(status)
      return status.to_s if PermitApplication.statuses.key?(status.to_s)

      PermitApplication.statuses.key(status).to_s
    end

    def withdrawn_count
      submitted_in_range.where(id: resolved_ids, status: :withdrawn).count
    end

    def outcome_rows
      counts = submitted_in_range.where(id: resolved_ids).group(:status).count
      RESOLVED_STATUSES.map do |status|
        {
          "outcome" => status.humanize,
          "count" => count_for_status(counts, status)
        }
      end
    end

    def count_for_status(counts, status)
      counts[status].to_i + counts[status.to_sym].to_i +
        counts[PermitApplication.statuses[status]].to_i
    end

    def first_submitted_at_by_id
      @first_submitted_at_by_id ||=
        submitted_in_range.pluck(:id, Arel.sql(FIRST_SUBMITTED_AT_SQL)).to_h
    end

    def viewed_submission_seconds
      @viewed_submission_seconds ||=
        SubmissionVersion
          .where(permit_application_id: submitted_ids)
          .where.not(viewed_at: nil)
          .pluck(:created_at, :viewed_at)
          .map { |created_at, viewed_at| viewed_at - created_at }
    end

    def resolution_at_by_id
      @resolution_at_by_id ||=
        begin
          result = {}
          ApplicationAudit
            .where(auditable_type: "PermitApplication")
            .where("audited_changes ? 'status'")
            .find_each do |audit|
              status = new_status_from(audit.audited_changes)
              next unless RESOLVED_STATUSES.include?(status)

              id = audit.auditable_id
              result[id] = [result[id], audit.created_at].compact.min
            end
          result
        end
    end

    def new_status_from(changes)
      raw = Array.wrap(changes["status"]).last
      return raw.to_s if PermitApplication.statuses.key?(raw.to_s)

      PermitApplication.statuses.key(raw.to_i).to_s
    end

    def median_days_to_first_review
      round_days(median(viewed_submission_seconds))
    end

    def median_days_to_resolution
      seconds =
        resolved_ids.filter_map do |id|
          resolved_at = resolution_at_by_id[id]
          submitted = first_submitted_at_by_id[id]
          next if resolved_at.blank? || submitted.blank?

          resolved_at - submitted
        end
      round_days(median(seconds))
    end

    def excluded_timing_count
      unviewed_submissions =
        SubmissionVersion.where(
          permit_application_id: submitted_ids,
          viewed_at: nil
        ).count
      missing_resolution =
        resolved_ids.count { |id| resolution_at_by_id[id].blank? }
      unviewed_submissions + missing_resolution
    end

    def timing_start_label
      earliest =
        ApplicationAudit.where(auditable_type: "PermitApplication").minimum(
          :created_at
        )
      earliest&.to_date&.iso8601 ||
        I18n.t("reports.review_process.timing_unavailable")
    end
  end
end
