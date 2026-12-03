export enum EFlashMessageStatus {
  error = "error",
  success = "success",
  warning = "warning",
  info = "info",
  special = "special",
}

export enum EPreviewStatus {
  invited = "invited",
  access = "access",
  expired = "expired",
  revoked = "revoked",
}

export enum EFileUploadAttachmentType {
  RequirementDocument = "RequirementDocument",
  SupportingDocument = "SupportingDocument",
  ProjectDocument = "ProjectDocument",
  MeetingRequestDocument = "MeetingRequestDocument",
  NoteAttachmentDocument = "NoteAttachmentDocument",
  ReportDocument = "ReportDocument",
  ResourceDocument = "ResourceDocument",
  DesignDocument = "DesignDocument",
  InfoDocument = "InfoDocument",
}

export enum EProjectMeetingStatus {
  draft = "draft",
  open = "open",
  scheduled = "scheduled",
  completed = "completed",
  withdrawn = "withdrawn",
}

export enum EProjectMeetingContactMethod {
  phone = "phone",
  inPerson = "in_person",
  videoconference = "videoconference",
}

export enum EProjectMeetingScheduleMode {
  schedule = "schedule",
  reschedule = "reschedule",
}

export enum EProjectMeetingSortFields {
  submittedAt = "submitted_at",
  projectNumber = "project_number",
  projectAddress = "project_address",
  contactName = "contact_name",
  confirmedDate = "confirmed_date",
  projectDescription = "project_description",
  status = "status",
}

export enum EProjectMeetingRequesterRelationship {
  ownerOrLandholder = "owner_or_landholder",
  leaseholderOrTenant = "leaseholder_or_tenant",
  ownersRepresentative = "owners_representative",
  other = "other",
}

export enum EMeetingRequestDocumentType {
  supporting = "supporting",
  authorization = "authorization",
}

export enum ENoteableType {
  ProjectMeeting = "ProjectMeeting",
  SubmissionVersion = "SubmissionVersion",
  PermitApplication = "PermitApplication",
}

export enum ENoteKind {
  meeting = "meeting",
  jurisdictionMessage = "jurisdiction_message",
  submitterMessage = "submitter_message",
  creationMessage = "creation_message",
}

export enum ERevisionRequestType {
  FieldRevisionRequest = "FieldRevisionRequest",
  SupportingDocumentRevisionRequest = "SupportingDocumentRevisionRequest",
}

export enum ESubmissionContactClass {
  application = "ApplicationSubmissionContact",
  meeting = "MeetingSubmissionContact",
  propertyInformation = "PropertyInformationSubmissionContact",
}

export enum EResourceCategory {
  planningZoning = "planning_zoning",
  bylawsRequirements = "bylaws_requirements",
  gisMapping = "gis_mapping",
  additionalResources = "additional_resources",
  projectMeetingAuthorization = "project_meeting_authorization",
}

export enum EResourceType {
  file = "file",
  link = "link",
}

export enum EPermitApplicationStatus {
  newDraft = "new_draft",
  newlySubmitted = "newly_submitted",
  inReview = "in_review",
  revisionsRequested = "revisions_requested",
  resubmitted = "resubmitted",
  approved = "approved",
  issued = "issued",
  withdrawn = "withdrawn",
  ephemeral = "ephemeral",
}

export enum EPermitApplicationStatusGroup {
  draft = "draft",
  submitted = "submitted",
}

export enum ETemplateVersionStatus {
  published = "published",
  scheduled = "scheduled",
  deprecated = "deprecated",
  draft = "draft",
}

export enum ExternalApiKeyStatus {
  active = "active",
  notActive = "notActive",
}

export enum EExternalApiVersion {
  v1 = "v1",
  v2 = "v2",
}

export enum EUserRoles {
  submitter = "submitter",
  regionalReviewManager = "regional_review_manager",
  reviewManager = "review_manager",
  reviewer = "reviewer",
  superAdmin = "super_admin",
  technicalSupport = "technical_support",
}

export enum ERequirementLibrarySortFields {
  name = "name",
  associations = "associations",
  requirementLabels = "requirement_labels",
  updatedAt = "updated_at",
}

export enum EQuestionBankSortFields {
  name = "name",
  associations = "associations",
  updatedAt = "updated_at",
}

export enum EJurisdictionTypes {
  subDistrict = "SubDistrict",
  regionalDistrict = "RegionalDistrict",
}

export enum EJurisdictionSortFields {
  reverseQualifiedName = "reverse_qualified_name",
  reviewManagersSize = "review_managers_size",
  reviewersSize = "reviewers_size",
  permitApplicationsSize = "permit_applications_size",
  regionalDistrict = "regional_district_name",
  inboxEnabled = "inbox_enabled",
}

export enum EUserSortFields {
  role = "role",
  email = "email",
  name = "name",
  createdAt = "created_at",
  lastSignInAt = "last_sign_in_at",
}

export enum ERequirementTemplateSortFields {
  nickname = "nickname",
  templateCategoryLabel = "template_category_label",
  tags = "tags",
  currentVersion = "current_version",
  availableIn = "available_in",
}

export enum EReleaseNoteSortFields {
  releaseDate = "release_date",
  lastEdited = "updated_at",
  status = "status",
}

export enum EReleaseNoteStatus {
  draft = "draft",
  published = "published",
}

export enum EReleaseNoteType {
  software = "software",
  content = "content",
}

export enum EReleaseNoteNotificationAudience {
  allUsers = "all_users",
  submitters = "submitters",
  staff = "staff",
  none = "none",
}

export enum EPreCheckSortFields {
  fullAddress = "full_address",
  updatedAt = "updated_at",
  status = "status",
}

export enum EContactSortFields {
  title = "role/position",
  name = "name",
  email = "email",
  phone = "phone",
  address = "address",
}

export enum EPermitApplicationSortFields {
  number = "number",
  tags = "tags",
  submitter = "submitter",
  submittedAt = "submitted_at",
  viewedAt = "viewed_at",
  status = "status",
}

export enum EProjectPermitApplicationSortFields {
  permit = "template_nickname",
  assignedTo = "review_delegatee_name",
  permitApplicationNumber = "number",
  updatedAt = "updated_at",
  status = "status",
}

export enum EProjectMembershipSortFields {
  name = "name",
  role = "role",
  access = "access",
  status = "status",
}

export enum EPermitApplicationSubmitterSortFields {
  number = "number",
  tags = "tags",
  submitter = "submitter",
  submittedAt = "submitted_at",
  viewedAt = "viewed_at",
  status = "status",
  createdAt = "created_at",
  updatedAt = "updated_at",
}

export enum EPermitApplicationReviewerSortFields {
  status = "status",
  number = "number",
  referenceNumber = "reference_number",
  tags = "tags",
  submitter = "submitter",
  viewedAt = "viewed_at",
  submittedAt = "submitted_at",
}

export enum ESortDirection {
  ascending = "asc",
  descending = "desc",
}

export enum ETagType {
  requirementTemplate = "RequirementTemplate",
  requirementBlock = "RequirementBlock",
  infoDocument = "InfoDocument",
  requirementQuestion = "RequirementQuestion",
}

export enum ERequirementType {
  text = "text",
  number = "number",
  checkbox = "checkbox",
  select = "select",
  multiOptionSelect = "multi_option_select",
  date = "date",
  file = "file",
  radio = "radio",
  address = "address",
  bcaddress = "bcaddress",
  textArea = "textarea",
  energyStepCodePart9 = "energy_step_code",
  energyStepCodePart3 = "energy_step_code_part_3",
  pidInfo = "pid_info",
  phone = "phone",
  email = "email",
  generalContact = "general_contact",
  professionalContact = "professional_contact",
  multiplySumGrid = "multiply_sum_grid",
  architecturalDrawing = "architectural_drawing",
}

export enum ENumberUnit {
  mm = "mm",
  cm = "cm",
  m = "m",
  in = "in",
  ft = "ft",
  mi = "mi",
  sqm = "sqm",
  sqft = "sqft",
  cad = "cad",
}

export enum EPermitBlockStatus {
  draft = "draft",
  inProgress = "in_progress",
  ready = "ready",
}

export enum ECollaborationType {
  submission = "submission",
  review = "review",
}

export enum EStepCodeChecklistStage {
  preConstruction = "pre_construction",
  midConstruction = "mid_construction",
  asBuilt = "as_built",
}

export enum EStepCodeStageStatus {
  notStarted = "not_started",
  inProgress = "in_progress",
  complete = "complete",
}

export enum EStepCodeChecklistStatus {
  draf = "draft",
  complete = "complete",
}

export enum EStepCodeCompliancePath {
  stepCodeERS = "step_code_ers",
  stepCodeNECB = "step_code_necb",
  passiveHouse = "passive_house",
  stepCode = "step_code",
}

export enum EStepCodePrescriptiveValue {
  zeroCarbon = "zero_carbon",
  carbon = "carbon",
}

export enum EStepCodeAirtightnessValue {
  twoPointFive = "two_point_five",
  threePointTwo = "three_point_two",
}

export enum EStepCodeEPCTestingTargetType {
  ach = "ach",
  nla = "nla",
  nlr = "nlr",
}

export enum EStepCodeBuildingType {
  laneway = "laneway",
  singleDetached = "single_detached",
  doulbleDetached = "double_detached",
  row = "row",
  multiPlex = "multi_plex",
  singleDetachedWithSuite = "single_detached_with_suite",
  lowRiseMURB = "low_rise_murb",
  stackedDuplex = "stacked_duplex",
  triplex = "triplex",
  retail = "retail",
  other = "other",
}

export enum ESpaceHeatingCoolingVariant {
  principal = "principal",
  secondary = "secondary",
}

export enum EWindowsGlazedDoorsPerformanceType {
  usi = "usi",
  uimp = "u_imp",
}

export enum EDoorsPerformanceType {
  rsi = "rsi",
  usi = "usi",
}

export enum ESpaceHeatingCoolingPerformanceType {
  afue = "afue",
  hspf = "hspf",
  sse = "sse",
  cop = "cop",
  seer = "seer",
}

export enum EHotWaterPerformanceType {
  percentEff = "percent_eff",
  afue = "afue",
  uef = "uef",
  ef = "ef",
  eer = "eer",
}

export enum EFossilFuelsPresence {
  yes = "yes",
  no = "no",
  unknown = "unknown",
}

export enum EEnergyStep {
  two = "2",
  three = "3",
  four = "4",
  five = "5",
}

export enum EZeroCarbonStep {
  zero = "0",
  one = "1",
  two = "2",
  three = "3",
  four = "4",
}

export enum ERequirementContactFieldItemType {
  contactType = "contactType",
  firstName = "firstName",
  lastName = "lastName",
  email = "email",
  phone = "phone",
  title = "title",
  address = "address",
  organization = "organization",
  businessName = "businessName",
  businessLicense = "businessLicense",
  professionalAssociation = "professionalAssociation",
  professionalNumber = "professionalNumber",
}

export enum EGovFeedbackResponseNoReason {
  unclear = "This information is unclear",
  missingInfo = "This page is missing the information I need",
  notRelated = "This page is not related to what I searched for",
  other = "Other",
}

export enum ESocketDomainTypes {
  notification = "notification",
  permitApplication = "permit_application",
  template_version = "template_version",
  jurisdiction = "jurisdiction",
}

export enum ESocketEventTypes {
  update = "update",
  new = "new",
}

export enum EPermitApplicationSocketEventTypes {
  updateCompliance = "update_compliance",
  updateSupportingDocuments = "update_supporting_documents",
  updatePermitBlockStatus = "update_permit_block_status",
  selectiveZipReady = "selective_zip_ready",
}

export enum EJurisdictionSocketEventTypes {
  unviewedSubmissionsCountUpdated = "unviewed_submissions_count_updated",
  unviewedProjectsCountUpdated = "unviewed_projects_count_updated",
}

export enum EEnabledElectiveFieldReason {
  bylaw = "bylaw",
  zoning = "zoning",
  policy = "policy",
}

export enum ECustomEvents {
  handlePermitApplicationUpdate = "handlePermitApplicationUpdate",
  openRequestRevision = "openRequestRevision",
  openPreviousSubmission = "openPreviousSubmission",
}

export enum EExportFormat {
  csv = "csv",
  json = "json",
}

export enum EReportingColumns {
  name = "name",
  description = "description",
  href = "href",
}

export enum EEnergyStepCodeDependencyRequirementCode {
  energyStepCodeMethod = "energy_step_code_method",
  energyStepCodeToolPart9 = "energy_step_code_tool_part_9",
  energyStepCodeReportFile = "energy_step_code_report_file",
  energyStepCodeH2000File = "energy_step_code_h2000_file",
}

export enum EEnergyStepCodePart3DependencyRequirementCode {
  energyStepCodeMethod = "energy_step_code_method",
  energyStepCodeToolPart3 = "energy_step_code_tool_part_3",
  energyStepCodeReportFile = "energy_step_code_report_file",
}

export enum EAutoComplianceModule {
  DigitalSealValidator = "DigitalSealValidator",
  ParcelInfoExtractor = "ParcelInfoExtractor",
  PermitApplication = "PermitApplication",
  HistoricSite = "HistoricSite",
}

export enum EAutoComplianceType {
  fileValidator = "file_validator",
  externalValueExtractor = "external_value_extractor",
  internalValueExtractor = "internal_value_extractor",
  externalOptionsMapper = "external_options_mapper",
}

export enum EDeprecationReason {
  newPublish = "new_publish",
  unscheduled = "unscheduled",
}

export enum EFollowableTypes {
  permitTemplate = "PermitTemplate",
}

export enum ERequirementChangeAction {
  added = "added",
  changed = "changed",
  removed = "removed",
}

export enum ENotificationActionType {
  newTemplateVersionPublish = "new_template_version_publish",
  publishedTemplateMissingRequirementsMapping = "published_template_missing_requirements_mapping",
  scheduledTemplateMissingRequirementsMapping = "scheduled_template_missing_requirements_mapping",
  customizationUpdate = "customization_update",
  submissionCollaborationAssignment = "submission_collaboration_assignment",
  submissionCollaborationUnassignment = "submission_collaboration_unassignment",
  reviewCollaborationAssignment = "review_collaboration_assignment",
  reviewCollaborationUnassignment = "review_collaboration_unassignment",
  permitBlockStatusReady = "permit_block_status_ready",
  applicationSubmission = "application_submission",
  applicationRevisionsRequest = "application_revisions_request",
  applicationsAdded = "applications_added",
  reviewStarted = "review_started",
  stepCodeReportGenerated = "step_code_report_generated",
  preCheckSubmitted = "pre_check_submitted",
  preCheckCompleted = "pre_check_completed",
  fileUploadFailed = "file_upload_failed",
  resourceReminder = "resource_reminder",
  projectMeetingSubmitted = "project_meeting_submitted",
  projectMeetingScheduled = "project_meeting_scheduled",
  projectMeetingRescheduled = "project_meeting_rescheduled",
  projectMeetingNoteAdded = "project_meeting_note_added",
  projectReviewCollaborationAssignment = "project_review_collaboration_assignment",
  projectReviewCollaborationUnassignment = "project_review_collaboration_unassignment",
  projectMembershipInvitation = "project_membership_invitation",
  releaseNotePublish = "release_note_publish",
}

export enum ECollaboratorType {
  delegatee = "delegatee",
  assignee = "assignee",
}

export enum EJurisdictionExternalApiState {
  jOn = "j_on",
  jOff = "j_off",
  gOff = "g_off",
}

export enum EPermitApplicationReviewStatus {
  ReadyForReview = "ready_for_review",
}

export enum EClimateZone {
  zone4 = "zone_4",
  zone5 = "zone_5",
  zone6 = "zone_6",
  zone7a = "zone_7a",
  zone7b = "zone_7b",
  zone8 = "zone_8",
}

export enum EBuildingCodeVersion {
  BCBC2002 = "BCBC_2024",
  BCBC2018Rev5 = "BCBC_2018_rev_5",
  BCBC2018Rev4 = "BCBC_2018_rev_4",
  BCBC2018Rev3 = "BCBC_2018_rev_3",
  BCBC2018Rev2 = "BCBC_2018_rev_2",
  BCBC2018Rev1 = "BCBC_2018_rev_1",
}

export enum EProjectStage {
  newDraft = "new_draft",
  newlySubmitted = "newly_submitted",
  revisionsRequested = "revisions_requested",
  resubmitted = "resubmitted",
}

export enum EBaselineOccupancyKey {
  performingArtsAssembly = "performing_arts_assembly",
  otherAssembly = "other_assembly",
  arenaAssembly = "arena_assembly",
  openAirassembly = "open_air_assembly",
  detention = "detention",
  treatment = "treatment",
  care = "care",
  highHazardindustrial = "high_hazard_industrial",
  mediumHazardIndustrial = "medium_hazard_industrial",
  lowHazardIndustrial = "low_hazard_industrial",
}

export enum EStepCodeOccupancyKey {
  hotelMotel = "hotel_motel",
  residential = "residential",
  office = "office",
  other = "other",
  mercantile = "mercantile",
}

export enum EBaselinePerformanceRequirement {
  step2NECB = "step_2_necb",
  ASHRAE = "ashrae",
  percentBetterAshrae = "%_better_ashrae",
  NECB = "necb",
  percentBetterNECB = "%_better_necb",
}
export enum EIsSuiteSubMetered {
  yes = "yes",
  no = "no",
  notApplicable = "not_applicable",
}

export enum EPart3StepCodeSoftware {
  IESVE = "ies_ve",
  energyPlus = "energy_plus",
  designBuilder = "design_builder",
  openStudio = "open_studio",
  eQuest = "e_quest",
  DOE2Other = "doe_2_other",
  PHPP = "phpp",
  other = "other",
}

export enum EPart3BuildingType {
  mixedUse = "mixedUse",
  stepCode = "stepCode",
  baseline = "baseline",
}

export enum EHeatingSystemPlant {
  none = "none",
  airSourceHeatPump = "air_source_heat_pump",
  groundSourceHeatPump = "ground_source_heat_pump",
  airSourceVRF = "air_source_vrf",
  groundSourceVRF = "ground_source_vrf",
  gasBoiler = "gas_boiler",
  districtSystem = "district_system",
  other = "other",
}

export enum EHeatingSystemType {
  electricBaseboard = "electric_baseboard",
  hydronicBasebaord = "hydronic_basebaord",
  hydronicFanCoils = "hydronic_fan_coils",
  VAVReheat = "vav_reheat",
  airSourceHeatPump = "air_source_heat_pump",
  VRFUnits = "vrf_units",
  radiantFloorCooling = "radiant_floor_cooling",
  gasFiredRooftop = "gas_fired_rooftop",
  electricResistanceRooftop = "electric_resistance_rooftop",
  heatPumpRooftop = "heat_pump_rooftop",
  other = "other",
}

export enum ECoolingSystemPlant {
  none = "none",
  airCooledChiller = "air_cooled_chiller",
  waterCooledChiller = "water_cooled_chiller",
  airSourceHeatPump = "air_source_heat_pump",
  groundSourceHeatPump = "ground_source_heat_pump",
  airSourceVRF = "air_source_vrf",
  groundSourceVRF = "ground_source_vrf",
  other = "other",
}

export enum ECoolingSystemType {
  ptac = "ptac",
  hydronicFanCoils = "hydronic_fan_coils",
  hydronicBaseboards = "hydronic_baseboards",
  VRFUnits = "vrf_units",
  radiantFloorCeiling = "radiant_floor_ceiling",
  none = "none",
  other = "other",
}

export enum EDHWSystemType {
  heatPumpSpaceHeating = "heat_pump_space_heating",
  airSourceHeatPump = "air_source_heat_pump",
  groundSourcHeatPump = "ground_source_heat_pump",
  gasSpaceHeating = "gas_space_heating",
  gas = "gas",
  suiteElectric = "suite_electric",
  suiteGas = "suite_gas",
  other = "other",
}

export enum EFuelType {
  electricity = "electricity",
  naturalGas = "natural_gas",
  districtEnergy = "district_energy",
  propane = "propane",
  lightFuelOil = "light_fuel_oil",
  heavyFuelOil = "heavy_fuel_oil",
  dieselFuel = "diesel_fuel",
  woodFuel = "wood_fuel",
  other = "other",
}

export enum EEnergyOutputUseType {
  interiorLighting = "interior_lighting",
  exteriorLighting = "exterior_lighting",
  heatingGeneral = "heating_general",
  cooling = "cooling",
  pumps = "pumps",
  fans = "fans",
  domesticHotWater = "domestic_hot_water",
  plugLoads = "plug_loads",
  other = "other",
}

export enum EEnergyOutputSource {
  modelled = "modelled",
  reference = "reference",
}

export enum EDocumentReferenceDocumentType {
  architecturalDrawing = "architectural_drawing",
  mechanicalDrawing = "mechanical_drawing",
  electricalDrawing = "electrical_drawing",
  other = "other",
}

export enum EStepCodeType {
  part3StepCode = "Part3StepCode",
  part9StepCode = "Part9StepCode",
}

export enum EPermitProjectSortFields {
  title = "title",
  location = "location",
  submitter = "submitter",
  updatedAt = "updated_at",
  state = "state",
}

export enum EProjectAuditSortFields {
  createdAt = "created_at",
}

export enum EPermitProjectRollupStatus {
  empty = "empty",
  newDraft = "new_draft",
  newlySubmitted = "newly_submitted",
  inReview = "in_review",
  revisionsRequested = "revisions_requested",
  resubmitted = "resubmitted",
  approved = "approved",
  issued = "issued",
  withdrawn = "withdrawn",
}

export enum EProjectAccess {
  limited = "limited",
  expanded = "expanded",
  full = "full",
}

export enum EProjectContactDesignation {
  none = "none",
  primary = "primary",
  alternate = "alternate",
}

export enum EProjectGrantKind {
  block = "block",
  application = "application",
}

export enum EProjectMembershipStatus {
  active = "active",
  pending = "pending",
  expired = "expired",
}

export enum EProjectState {
  draft = "draft",
  queued = "queued",
  waiting = "waiting",
  inProgress = "in_progress",
  ready = "ready",
  permitIssued = "permit_issued",
  active = "active",
  complete = "complete",
  closed = "closed",
}

export enum EPermitProjectInboxSortFields {
  projectNumber = "number",
  address = "full_address",
  applications = "total_permits_count",
  daysInQueue = "days_in_queue",
  assigned = "assigned",
  state = "state",
}

export enum EPermitApplicationInboxSortFields {
  status = "status",
  permitType = "template_nickname",
  address = "full_address",
  projectNumber = "project_number",
  daysInQueue = "days_in_queue",
  assigned = "review_delegatee_name",
}

export enum EInboxViewMode {
  projects = "projects",
  applications = "applications",
}

export enum EInboxDisplayMode {
  list = "list",
  columns = "columns",
}

export enum ERadioFilterValue {
  include = "include",
  hide = "hide",
  onlyShow = "only_show",
}

export enum EStepCodeSortFields {
  type = "type",
  permitProjectTitle = "permit_project_title",
  fullAddress = "full_address",
  updatedAt = "updated_at",
}

export enum EPreCheckServicePartner {
  archistar = "archistar",
}

export enum EPreCheckStatus {
  draft = "draft",
  processing = "processing",
  complete = "complete",
}

export enum EPreCheckAssessmentResult {
  passed = "passed",
  failed = "failed",
}

export enum EOverheatingCodeStatus {
  draft = "draft",
  submitted = "submitted",
}

export enum EOverheatingCodeSortFields {
  issuedTo = "issued_to",
  projectNumber = "project_number",
  buildingModel = "building_model",
  fullAddress = "full_address",
}

// [OVERHEATING TODO] Units field purpose unclear — btuh is already labeled on the capacity input
export enum EOverheatingCodeCoolingZoneUnits {
  imperial = "imperial",
  metric = "metric",
}

export enum EGeneralContactType {
  adjacentOwner = "adjacentOwner",
  applicant = "applicant",
  builder = "builder",
  business = "business",
  contractor = "contractor",
  designer = "designer",
  developer = "developer",
  lawyer = "lawyer",
  propertyManager = "propertyManager",
  purchaser = "purchaser",
  owner = "owner",
  tenant = "tenant",
  siteContact = "siteContact",
}

export enum EProfessionalContactType {
  architect = "architect",
  coordinatingRegisteredProfessional = "coordinatingRegisteredProfessional",
  engineer = "engineer",
  civilEngineer = "civilEngineer",
  electricalEngineer = "electricalEngineer",
  energyAdvisor = "energyAdvisor",
  fireSuppressionEngineer = "fireSuppressionEngineer",
  fireContact = "fireContact",
  geotechnicalEngineer = "geotechnicalEngineer",
  lawyer = "lawyer",
  mechanical = "mechanical",
  mechanicalEngineer = "mechanicalEngineer",
  plumbingEngineer = "plumbingEngineer",
  plumber = "plumber",
  qualifiedEnvironmentalProfessional = "qualifiedEnvironmentalProfessional",
  registeredOnsiteWastewaterPractitioner = "registeredOnsiteWastewaterPractitioner",
  structuralEngineer = "structuralEngineer",
  surveyor = "surveyor",
}

export enum EFileScanStatus {
  pending = "pending",
  clean = "clean",
  infected = "infected",
}

export enum EDataValidationOperation {
  min = "min",
  max = "max",
  before = "before",
  after = "after",
  minSelectedCount = "min_selected_count",
  maxSelectedCount = "max_selected_count",
  allowedFileTypes = "allowed_file_types",
}

export enum EConditionalThen {
  show = "show",
  hide = "hide",
  require = "require",
}

export enum EConditionalOperator {
  isEqual = "isEqual",
  isNotEqual = "isNotEqual",
  greaterThan = "greaterThan",
  greaterThanOrEqual = "greaterThanOrEqual",
  lessThan = "lessThan",
  lessThanOrEqual = "lessThanOrEqual",
  isDateEqual = "isDateEqual",
  isNotDateEqual = "isNotDateEqual",
  dateGreaterThan = "dateGreaterThan",
  dateGreaterThanOrEqual = "dateGreaterThanOrEqual",
  dateLessThan = "dateLessThan",
  dateLessThanOrEqual = "dateLessThanOrEqual",
  isEmpty = "isEmpty",
  isNotEmpty = "isNotEmpty",
}
