class AutomatedCompliance::AutopopulateJob
  include Sidekiq::Worker
  sidekiq_options queue: :websocket, lock: :until_executed

  def perform(permit_application_id)
    permit_application = PermitApplication.find(permit_application_id)
    return if permit_application.blank?
    unfilled = permit_application.automated_compliance_unique_unfilled_modules

    if unfilled.length > 0
      unfilled.each do |cm_name|
        begin
          match(cm_name, permit_application)
        rescue StandardError => e
          Rails.logger.error(
            "Autopopulate module #{cm_name} failed for permit_application #{permit_application_id}: #{e.class} #{e.message}"
          )
        end
      end
      permit_application.reload.broadcast_compliance
    end
  end

  def match(compliance_module_name, permit_application)
    unless (
             %w[
               DigitalSealValidator
               ParcelInfoExtractor
               HistoricSite
               PermitApplication
             ]
           ).include? compliance_module_name
      # AlrValidator
      Rails.logger.error "unsafe compliance module called #{compliance_module_name}"
      return
    end
    # looks for a matching job, if not, runs the module directly
    if Object.const_defined?(
         "AutomatedCompliance::#{compliance_module_name}Job"
       )
      "AutomatedCompliance::#{compliance_module_name}Job".safe_constantize.perform_async(
        permit_application.id
      )
    else
      "AutomatedCompliance::#{compliance_module_name}"
        .safe_constantize
        .new
        .call(permit_application)
    end
  end
end
