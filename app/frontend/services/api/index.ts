import { ApiResponse, ApisauceInstance, create, Monitor } from "apisauce"
import { IRevisionRequestForm } from "../../components/domains/permit-application/revision-sidebar"
import { IJurisdictionTemplateVersionCustomizationForm } from "../../components/domains/requirement-template/screens/jurisdiction-edit-digital-permit-screen"
import { TContactFormData } from "../../components/shared/contact/create-edit-contact-modal"
import { IExplainer } from "../../models/explainer"
import { IExternalApiKey } from "../../models/external-api-key"
import { IHelpVideo } from "../../models/help-video"
import { IHelpVideoSection } from "../../models/help-video-section"
import { IInfoDocument } from "../../models/info-document"
import { IIntegrationMapping } from "../../models/integration-mapping"
import { IJurisdiction } from "../../models/jurisdiction"
import { IExplainerPermit, IJurisdictionExplainer } from "../../models/jurisdiction-explainer"
import { IJurisdictionTemplateVersionCustomization } from "../../models/jurisdiction-template-version-customization"
import { INote } from "../../models/note"
import { IOverheatingCode } from "../../models/overheating-code"
import { IPart3StepCode } from "../../models/part-3-step-code"
import { IPart3StepCodeChecklist } from "../../models/part-3-step-code-checklist"
import { IPart9StepCode } from "../../models/part-9-step-code"
import { IPart9StepCodeChecklist } from "../../models/part-9-step-code-checklist"
import { IPermitApplication } from "../../models/permit-application"
import { IPermitCollaboration } from "../../models/permit-collaboration"
import { IPermitProject } from "../../models/permit-project"
import { IPreCheck } from "../../models/pre-check"
import { IProjectAudit } from "../../models/project-audit"
import { IProjectMeeting } from "../../models/project-meeting"
import { IReleaseNote } from "../../models/release-note-model"
import { IRequirementBlock } from "../../models/requirement-block"
import { IRequirementQuestion } from "../../models/requirement-question"
import { IRequirementTemplate } from "../../models/requirement-template"
import { ITemplateCategory } from "../../models/template-category"
import { ITemplateVersion } from "../../models/template-version"
import { ITemplateVersionPreview } from "../../models/template-version-preview"
import { IUser } from "../../models/user"
import { ISiteConfigurationStore } from "../../stores/site-configuration-store"
import { IStepCode } from "../../stores/step-code-store"
import {
  IExplainerParams,
  IExternalApiKeyParams,
  IIntegrationMappingUpdateParams,
  IPermitProjectUpdateParams,
  IRequirementBlockParams,
  IRequirementQuestionParams,
  IRequirementTemplateUpdateParams,
  ITagSearchParams,
} from "../../types/api-request"
import {
  IAcceptInvitationResponse,
  IApiResponse,
  ICollaboratorSearchResponse,
  IJurisdictionPermitApplicationResponse,
  IJurisdictionProjectMeetingResponse,
  IJurisdictionResponse,
  INoteResponse,
  INotificationResponse,
  IOptionResponse,
  IPageMeta,
  IProjectMeetingResponse,
  IProjectMembershipsResponse,
  IRequirementBlockResponse,
  IRequirementQuestionResponse,
  IRequirementTemplateResponse,
  IUsersResponse,
} from "../../types/api-responses"
import {
  ECollaborationType,
  ECollaboratorType,
  EJurisdictionSortFields,
  EPermitApplicationInboxSortFields,
  EPermitApplicationSortFields,
  EPermitBlockStatus,
  EPermitProjectSortFields,
  EPreCheckSortFields,
  EProjectAccess,
  EProjectAuditSortFields,
  EProjectContactDesignation,
  EProjectGrantKind,
  EProjectMeetingSortFields,
  EProjectMembershipSortFields,
  EQuestionBankSortFields,
  EReleaseNoteSortFields,
  ERequirementLibrarySortFields,
  ERequirementTemplateSortFields,
  EStepCodeSortFields,
  EStepCodeType,
  ETemplateVersionStatus,
  EUserSortFields,
} from "../../types/enums"
import { IReportPayload, IReportSummary } from "../../types/report"
import {
  IContact,
  ICopyRequirementTemplateFormData,
  IJurisdictionFilters,
  IJurisdictionSearchFilters,
  INoteAttachmentDraft,
  IOption,
  IPart9ChecklistSelectOptions,
  IPermitApplicationInboxSearchFilters,
  IPermitApplicationSearchFilters,
  IPermitProjectSearchFilters,
  IProjectAuditSearchFilters,
  IProjectGrant,
  IProjectInvitation,
  IProjectMeetingInboxSearchFilters,
  IProjectMembership,
  IReportGenerationIssue,
  ISubmissionContact,
  ITemplateVersionDiff,
  TAutoComplianceModuleConfigurations,
  TCreateRequirementTemplateFormData,
  TReleaseNoteFormData,
  TReleaseNoteViewerContext,
  TSearchParams,
} from "../../types/types"
import { camelizeResponse, decamelizeRequest } from "../../utils"
import { getCsrfToken } from "../../utils/utility-functions"

interface ITemplateVersionFeedback {
  id: string
  sentiment: string
  body: string
  resolved: boolean
  createdAt: Date
  updatedAt: Date
  user?: IUser
  resolvedBy?: IUser | null
}

type TExplainerMeta = {
  relatedTemplateOptions?: IOption[]
  jurisdictionExplainers?: IJurisdictionExplainer[]
  relatedPermits?: IExplainerPermit[]
  permit?: IExplainerPermit | null
}

export class Api {
  client: ApisauceInstance

  constructor() {
    this.client = create({
      baseURL: "/api",
      headers: {
        "Cache-Control": "no-cache",
        "Content-Type": "application/json",
      },
      timeout: 30000,
      withCredentials: true,
    })

    this.client.addResponseTransform((response) => {
      response.data = camelizeResponse(response.data)
    })

    this.client.addRequestTransform((request) => {
      request.headers["X-CSRF-Token"] = getCsrfToken()
      request.params = decamelizeRequest(request.params)
      request.data = decamelizeRequest(request.data)
    })

    this.client.addRequestTransform((request) => {
      const persistedSandboxValues = JSON.parse(localStorage.getItem("SandboxStore"))
      request.headers["X-Sandbox-ID"] = persistedSandboxValues?.currentSandboxId
    })
  }

  addMonitor(monitor: Monitor) {
    this.client.addMonitor(monitor)
  }

  async resendConfirmation(userId: string) {
    return this.client.post<ApiResponse<IUser>>(`/users/${userId}/resend_confirmation`)
  }

  async reinviteUser(userId: string) {
    return this.client.post<ApiResponse<IUser>>(`/users/${userId}/reinvite`)
  }

  async login(params: { email: string; password: string }) {
    return this.client.post("/login", { user: params })
  }

  async logout() {
    return this.client.delete("/logout")
  }

  async validateToken() {
    return this.client.get("/validate_token")
  }

  async invite(params) {
    return this.client.post("/invitation", params)
  }

  async acceptInvitation(userId: string, params) {
    return this.client.post<IAcceptInvitationResponse>(`/users/${userId}/accept_invitation`, params)
  }

  async fetchInvitedUser(token: string) {
    return this.client.get<ApiResponse<IUser>>(`/invitations/${token}`)
  }

  async searchJurisdictions(params?: TSearchParams<EJurisdictionSortFields, IJurisdictionSearchFilters>) {
    return this.client.post<IJurisdictionResponse>("/jurisdictions/search", params)
  }

  async fetchJurisdiction(id) {
    return this.client.get<ApiResponse<IJurisdiction>>(`/jurisdictions/${id}`)
  }

  async fetchHelpVideoSections() {
    return this.client.get<ApiResponse<IHelpVideoSection[]>>(`/help_video_sections`)
  }

  async createHelpVideoSection(params) {
    return this.client.post<ApiResponse<IHelpVideoSection>>(`/help_video_sections`, { helpVideoSection: params })
  }

  async updateHelpVideoSection(id: string, params) {
    return this.client.patch<ApiResponse<IHelpVideoSection>>(`/help_video_sections/${id}`, { helpVideoSection: params })
  }

  async deleteHelpVideoSection(id: string) {
    return this.client.delete<ApiResponse<null>>(`/help_video_sections/${id}`)
  }

  async reorderHelpVideoSections(orderedIds: string[]) {
    return this.client.post<ApiResponse<IHelpVideoSection[]>>(`/help_video_sections/reorder`, { orderedIds })
  }

  async reorderHelpVideosInSection(sectionId: string, orderedIds: string[]) {
    return this.client.post<ApiResponse<IHelpVideoSection>>(`/help_video_sections/${sectionId}/reorder_videos`, {
      orderedIds,
    })
  }

  async fetchTemplateCategories() {
    return this.client.get<ApiResponse<ITemplateCategory[]>>(`/template_categories`)
  }

  async createTemplateCategory(params: { label: string }) {
    return this.client.post<ApiResponse<ITemplateCategory[]>>(`/template_categories`, {
      templateCategory: params,
    })
  }

  async updateTemplateCategory(id: string, params: { label: string }) {
    return this.client.patch<ApiResponse<ITemplateCategory[]>>(`/template_categories/${id}`, {
      templateCategory: params,
    })
  }

  async deleteTemplateCategory(id: string) {
    return this.client.delete<ApiResponse<ITemplateCategory[]>>(`/template_categories/${id}`)
  }

  async reorderTemplateCategories(orderedIds: string[]) {
    return this.client.post<ApiResponse<ITemplateCategory[]>>(`/template_categories/reorder`, { orderedIds })
  }

  async reorderTemplatesInCategory(categoryId: string, orderedIds: string[]) {
    return this.client.post<ApiResponse<ITemplateCategory[]>>(`/template_categories/${categoryId}/reorder_templates`, {
      orderedIds,
    })
  }

  async fetchHelpVideo(id: string) {
    return this.client.get<ApiResponse<IHelpVideo>>(`/help_videos/${id}`)
  }

  async createHelpVideo(params) {
    return this.client.post<ApiResponse<IHelpVideo>>(`/help_videos`, { helpVideo: params })
  }

  async updateHelpVideo(id: string, params) {
    return this.client.patch<ApiResponse<IHelpVideo>>(`/help_videos/${id}`, { helpVideo: params })
  }

  async deleteHelpVideo(id: string) {
    return this.client.delete<ApiResponse<null>>(`/help_videos/${id}`)
  }

  async publishHelpVideo(id: string) {
    return this.client.post<ApiResponse<IHelpVideo>>(`/help_videos/${id}/publish`)
  }

  async unpublishHelpVideo(id: string) {
    return this.client.post<ApiResponse<IHelpVideo>>(`/help_videos/${id}/unpublish`)
  }

  async fetchInfoDocuments(params?: { publishedOnly?: boolean }) {
    return this.client.get<ApiResponse<IInfoDocument[]>>(`/info_documents`, params)
  }

  async fetchInfoDocument(id: string) {
    return this.client.get<ApiResponse<IInfoDocument>>(`/info_documents/${id}`)
  }

  async createInfoDocument(params) {
    return this.client.post<ApiResponse<IInfoDocument>>(`/info_documents`, { infoDocument: params })
  }

  async updateInfoDocument(id: string, params) {
    return this.client.patch<ApiResponse<IInfoDocument>>(`/info_documents/${id}`, { infoDocument: params })
  }

  async deleteInfoDocument(id: string) {
    return this.client.delete<ApiResponse<null>>(`/info_documents/${id}`)
  }

  async publishInfoDocument(id: string) {
    return this.client.post<ApiResponse<IInfoDocument>>(`/info_documents/${id}/publish`)
  }

  async unpublishInfoDocument(id: string) {
    return this.client.post<ApiResponse<IInfoDocument>>(`/info_documents/${id}/unpublish`)
  }

  async reorderInfoDocuments(orderedIds: string[]) {
    return this.client.post<ApiResponse<IInfoDocument[]>>(`/info_documents/reorder`, { orderedIds })
  }

  async fetchPermitApplication(id: string, review?: boolean) {
    return this.client.get<ApiResponse<IPermitApplication>>(`/permit_applications/${id}`, { review })
  }

  async viewPermitApplication(id) {
    return this.client.post<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/mark_as_viewed`)
  }

  async acknowledgePublishedElectives(id: string, customizationChangeId: string) {
    return this.client.post<ApiResponse<null>>(`/permit_applications/${id}/acknowledge_published_electives`, {
      customizationChangeId,
    })
  }

  async unviewPermitApplication(id: string) {
    return this.client.post<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/mark_as_unviewed`)
  }

  async fetchLocalityTypeOptions() {
    return this.client.get<IOptionResponse>(`/jurisdictions/locality_type_options`)
  }

  async fetchContactOptions(query) {
    return this.client.get<IOptionResponse<IContact>>(`/contacts/contact_options`, { query })
  }

  async fetchJurisdictionOptions(filters: IJurisdictionFilters) {
    return this.client.get<IOptionResponse>(`/jurisdictions/jurisdiction_options`, {
      jurisdiction: { ...filters },
    })
  }

  async createJurisdiction(params) {
    return this.client.post<ApiResponse<IJurisdiction>>("/jurisdictions", { jurisdiction: params })
  }

  async updateJurisdiction(id, params) {
    return this.client.patch<ApiResponse<IJurisdiction>>(`/jurisdictions/${id}`, { jurisdiction: params })
  }

  async updateJurisdictionExternalApiEnabled(id: string, externalApiEnabled: boolean) {
    return this.client.patch<ApiResponse<IJurisdiction>>(`/jurisdictions/${id}/update_external_api_enabled`, {
      externalApiEnabled: externalApiEnabled,
    })
  }

  async fetchRequirementBlocks(params?: TSearchParams<ERequirementLibrarySortFields>) {
    return this.client.post<IRequirementBlockResponse>("/requirement_blocks/search", params)
  }

  async fetchRequirementBlock(id: string) {
    return this.client.get<ApiResponse<IRequirementBlock>>(`/requirement_blocks/${id}`)
  }

  async fetchRequirementQuestions(params?: TSearchParams<EQuestionBankSortFields>) {
    return this.client.post<IRequirementQuestionResponse>("/requirement_questions/search", params)
  }

  async fetchRequirementQuestion(id: string) {
    return this.client.get<ApiResponse<IRequirementQuestion>>(`/requirement_questions/${id}`)
  }

  async fetchJurisdictionUsers(jurisdictionId, params?: TSearchParams<EUserSortFields>) {
    return this.client.post<IUsersResponse>(`/jurisdictions/${jurisdictionId}/users/search`, params)
  }

  async fetchAdminUsers(params?: TSearchParams<EUserSortFields>) {
    return this.client.post<IUsersResponse>(`/users/search`, params)
  }

  async fetchPermitApplications(params?: TSearchParams<EPermitApplicationSortFields, IPermitApplicationSearchFilters>) {
    return this.client.post<IJurisdictionPermitApplicationResponse>(`/permit_applications/search`, params)
  }

  async fetchProjectPermitApplications(
    permitProjectId: string,
    params?: TSearchParams<EPermitApplicationSortFields, IPermitApplicationSearchFilters>
  ) {
    return this.client.post<IJurisdictionPermitApplicationResponse>(
      `/permit_projects/${permitProjectId}/permit_applications/search`,
      params
    )
  }

  async fetchPermitProjects(params?: TSearchParams<EPermitProjectSortFields, IPermitProjectSearchFilters>) {
    return this.client.post<ApiResponse<IPermitProject[]>>(`/permit_projects/search`, params)
  }

  async fetchPermitProject(id: string) {
    return this.client.get<ApiResponse<IPermitProject>>(`/permit_projects/${id}`)
  }

  async assignProjectReviewCollaborator(projectId: string, collaboratorId: string) {
    return this.client.post<ApiResponse<IPermitProject>>(
      `/permit_projects/${projectId}/assign_project_review_collaborator`,
      { collaboratorId }
    )
  }

  async unassignProjectReviewCollaborator(projectId: string, collaboratorId: string) {
    return this.client.delete<ApiResponse<IPermitProject>>(
      `/permit_projects/${projectId}/unassign_project_review_collaborator`,
      { collaboratorId }
    )
  }

  async fetchProjectAudits(
    projectId: string,
    params?: TSearchParams<EProjectAuditSortFields, IProjectAuditSearchFilters>
  ) {
    return this.client.post<ApiResponse<IProjectAudit[]>>(`/permit_projects/${projectId}/activities`, params)
  }

  async fetchPinnedProjects() {
    return this.client.get<ApiResponse<IPermitProject[]>>(`/permit_projects/pinned`)
  }

  async fetchPermitProjectJurisdictionOptions() {
    return this.client.get<IOptionResponse>(`/permit_projects/jurisdiction_options`)
  }

  async createPermitProject(projectData: {
    title: string
    fullAddress?: string
    pid?: string
    jurisdictionId?: string
    pin?: string
    latitude?: number
    longitude?: number
    projectContactEmail?: string
    projectContactPhone?: string
    useProfileContact?: boolean
  }) {
    return this.client.post<ApiResponse<IPermitProject>>("/permit_projects", { permitProject: projectData })
  }

  async createQaFullPermitProject(params: { jurisdictionId: string; title?: string }) {
    return this.client.post<ApiResponse<IPermitProject>>("/qa_tools/permit_projects/full", {
      qaFullPermitProject: params,
    })
  }

  async autofillQaPermitApplication(id: string) {
    return this.client.post<ApiResponse<IPermitApplication>>(`/qa_tools/permit_applications/${id}/autofill`)
  }

  async autofillQaPart3StepCode(id: string, params?: { stage?: string }) {
    return this.client.post<ApiResponse<IPart3StepCode>>(`/qa_tools/part_3_step_codes/${id}/autofill`, params)
  }

  async autofillQaPart9StepCode(id: string, params?: { stage?: string }) {
    return this.client.post<ApiResponse<IPart9StepCode>>(`/qa_tools/part_9_step_codes/${id}/autofill`, params)
  }

  async updatePermitProject(id: string, params: IPermitProjectUpdateParams) {
    return this.client.patch<ApiResponse<IPermitProject>>(`/permit_projects/${id}`, { permitProject: params })
  }

  async createProjectMeeting(permitProjectId: string) {
    return this.client.post<ApiResponse<IProjectMeeting>>(`/permit_projects/${permitProjectId}/meetings`)
  }

  async fetchProjectMeeting(id: string) {
    return this.client.get<ApiResponse<IProjectMeeting>>(`/project_meetings/${id}`)
  }

  async fetchProjectMeetingNotes(projectMeetingId: string) {
    return this.client.get<INoteResponse>(`/project_meetings/${projectMeetingId}/notes`)
  }

  async createProjectMeetingNote(projectMeetingId: string, body: string, attachments: INoteAttachmentDraft[] = []) {
    return this.client.post<ApiResponse<INote>>(`/project_meetings/${projectMeetingId}/notes`, {
      note: {
        body,
        noteAttachmentDocumentsAttributes: attachments.map(({ file }) => ({ file })),
      },
    })
  }

  async downloadProjectMeetingNotesCsv(projectMeetingId: string) {
    return this.client.get<BlobPart>(`/project_meetings/${projectMeetingId}/notes/download_csv`)
  }

  async downloadProjectMeetingCalendar(projectMeetingId: string) {
    return this.client.get<BlobPart>(`/project_meetings/${projectMeetingId}/download_calendar`)
  }

  async fetchPermitProjectNotes(permitProjectId: string) {
    return this.client.get<INoteResponse>(`/permit_projects/${permitProjectId}/notes`)
  }

  async fetchPermitProjectMemberships(
    permitProjectId: string,
    params?: TSearchParams<EProjectMembershipSortFields, { access?: EProjectAccess[]; roleTags?: string[] }>
  ) {
    return this.client.post<IProjectMembershipsResponse>(
      `/permit_projects/${permitProjectId}/memberships/search`,
      params
    )
  }

  async createPermitProjectMembership(
    permitProjectId: string,
    membership: {
      firstName: string
      lastName: string
      email: string
      roleTags?: string[]
      access?: EProjectAccess
      allowInvite?: boolean
      contactDesignation?: EProjectContactDesignation
    }
  ) {
    return this.client.post<IApiResponse<IProjectMembership, Record<string, never>>>(
      `/permit_projects/${permitProjectId}/memberships`,
      { membership }
    )
  }

  async reinvitePermitProjectMembership(permitProjectId: string, membershipId: string) {
    return this.client.post<IApiResponse<IProjectMembership, Record<string, never>>>(
      `/permit_projects/${permitProjectId}/memberships/${membershipId}/reinvite`
    )
  }

  async updatePermitProjectMembership(
    permitProjectId: string,
    membershipId: string,
    membership: {
      roleTags?: string[]
      contactDesignation?: EProjectContactDesignation
      access?: EProjectAccess
      allowInvite?: boolean
    }
  ) {
    return this.client.patch<IApiResponse<IProjectMembership, Record<string, never>>>(
      `/permit_projects/${permitProjectId}/memberships/${membershipId}`,
      { membership }
    )
  }

  async destroyPermitProjectMembership(permitProjectId: string, membershipId: string) {
    return this.client.delete<IApiResponse<null, Record<string, never>>>(
      `/permit_projects/${permitProjectId}/memberships/${membershipId}`
    )
  }

  async fetchProjectInvitation(token: string) {
    return this.client.get<IApiResponse<IProjectInvitation, Record<string, never>>>(`/project_invitations/${token}`)
  }

  async acceptProjectInvitation(token: string) {
    return this.client.post<
      IApiResponse<{ permitProjectId: string; projectTitle: string; membershipId: string }, Record<string, never>>
    >(`/project_invitations/${token}/accept`)
  }

  async shareProjectContactDetails(
    permitProjectId: string,
    membershipId: string,
    membership: {
      projectContactEmail?: string
      projectContactPhone?: string
      useProfileContact?: boolean
    }
  ) {
    return this.client.patch<IApiResponse<IProjectMembership, Record<string, never>>>(
      `/permit_projects/${permitProjectId}/memberships/${membershipId}/share_contact_details`,
      { membership }
    )
  }

  async declineProjectInvitation(token: string) {
    return this.client.post<IApiResponse<{ projectTitle: string }, Record<string, never>>>(
      `/project_invitations/${token}/decline`
    )
  }

  async downloadPermitProjectNotesCsv(permitProjectId: string) {
    return this.client.get<BlobPart>(`/permit_projects/${permitProjectId}/notes/download_csv`)
  }

  async fetchProjectMeetings(permitProjectId: string, params?: TSearchParams<EProjectMeetingSortFields>) {
    return this.client.post<IProjectMeetingResponse>(`/permit_projects/${permitProjectId}/meetings/search`, params)
  }

  async fetchJurisdictionProjectMeetings(
    jurisdictionId: string,
    params?: TSearchParams<EProjectMeetingSortFields, IProjectMeetingInboxSearchFilters>
  ) {
    return this.client.post<IJurisdictionProjectMeetingResponse>(
      `/jurisdictions/${jurisdictionId}/project_meetings/search`,
      params
    )
  }

  async updateProjectMeeting(permitProjectId: string, id: string, params: Record<string, unknown>) {
    return this.client.patch<ApiResponse<IProjectMeeting>>(`/permit_projects/${permitProjectId}/meetings/${id}`, {
      projectMeeting: params,
    })
  }

  async submitProjectMeeting(permitProjectId: string, id: string, params: Record<string, unknown>) {
    return this.client.post<ApiResponse<IProjectMeeting>>(`/permit_projects/${permitProjectId}/meetings/${id}/submit`, {
      projectMeeting: params,
    })
  }

  async withdrawProjectMeeting(permitProjectId: string, id: string) {
    return this.client.post<ApiResponse<IProjectMeeting>>(`/permit_projects/${permitProjectId}/meetings/${id}/withdraw`)
  }

  async rescheduleProjectMeeting(permitProjectId: string, id: string, params: Record<string, unknown>) {
    return this.client.post<ApiResponse<IProjectMeeting>>(
      `/permit_projects/${permitProjectId}/meetings/${id}/reschedule`,
      {
        projectMeeting: params,
      }
    )
  }

  async viewProjectMeeting(permitProjectId: string, id: string) {
    return this.client.post<ApiResponse<IProjectMeeting>>(
      `/permit_projects/${permitProjectId}/meetings/${id}/mark_as_viewed`
    )
  }

  async unviewProjectMeeting(permitProjectId: string, id: string) {
    return this.client.post<ApiResponse<IProjectMeeting>>(
      `/permit_projects/${permitProjectId}/meetings/${id}/mark_as_unviewed`
    )
  }

  async transitionProjectMeetingStatus(
    permitProjectId: string,
    id: string,
    targetStatus: string,
    params: Record<string, unknown>
  ) {
    return this.client.post<ApiResponse<IProjectMeeting>>(
      `/permit_projects/${permitProjectId}/meetings/${id}/transition_status`,
      {
        targetStatus,
        projectMeeting: params,
      }
    )
  }

  async pinPermitProject(id: string) {
    return this.client.post<ApiResponse<IPermitProject[]>>(`/permit_projects/${id}/pin`)
  }

  async unpinPermitProject(id: string) {
    return this.client.delete<ApiResponse<IPermitProject[]>>(`/permit_projects/${id}/unpin`)
  }

  async viewPermitProject(id: string) {
    return this.client.post<ApiResponse<IPermitProject>>(`/permit_projects/${id}/mark_as_viewed`)
  }

  async unviewPermitProject(id: string) {
    return this.client.post<ApiResponse<IPermitProject>>(`/permit_projects/${id}/mark_as_unviewed`)
  }

  async transitionPermitProjectState(id: string, targetState: string) {
    return this.client.post<ApiResponse<IPermitProject>>(`/permit_projects/${id}/transition_state`, {
      targetState,
    })
  }

  async transitionPermitApplicationStatus(id: string, targetStatus: string) {
    return this.client.post<IJurisdictionPermitApplicationResponse>(`/permit_applications/${id}/transition_status`, {
      targetStatus,
    })
  }

  async reorderPermitProjects(items: Array<{ id: string; inboxSortOrder: number }>) {
    return this.client.patch("/permit_projects/reorder", { items })
  }

  async reorderPermitApplications(items: Array<{ id: string; inboxSortOrder: number }>) {
    return this.client.patch("/permit_applications/reorder", { items })
  }

  async fetchCollaboratorsByJurisdiction(jurisdictionId: string, params?: TSearchParams<never, never>) {
    return this.client.post<ICollaboratorSearchResponse>(
      `/collaborators/jurisdictions/${jurisdictionId}/search`,
      params
    )
  }

  async fetchJurisdictionPermitApplications(
    jurisdictionId,
    params?:
      | TSearchParams<EPermitApplicationInboxSortFields, IPermitApplicationInboxSearchFilters>
      | TSearchParams<EPermitApplicationSortFields, IPermitApplicationSearchFilters>
  ) {
    return this.client.post<IJurisdictionPermitApplicationResponse>(
      `/jurisdictions/${jurisdictionId}/permit_applications/search`,
      params
    )
  }

  async fetchJurisdictionPermitProjects(jurisdictionId: string, params?: TSearchParams<any, any>) {
    return this.client.post<ApiResponse<IPermitProject[]>>(
      `/jurisdictions/${jurisdictionId}/permit_projects/search`,
      params
    )
  }

  async createProjectPermitApplications(
    permitProjectId: string,
    params: Array<{ templateVersionId: string; jurisdictionId?: string }>,
    note?: string
  ) {
    return this.client.post<ApiResponse<IPermitApplication[]>>(
      `/permit_projects/${permitProjectId}/permit_applications`,
      { permitApplications: params, ...(note ? { note } : {}) }
    )
  }

  async createRequirementBlock(params: IRequirementBlockParams) {
    return this.client.post<IRequirementBlockResponse>(`/requirement_blocks`, { requirementBlock: params })
  }

  async createRequirementQuestion(params: IRequirementQuestionParams) {
    return this.client.post<IRequirementQuestionResponse>(`/requirement_questions`, { requirementQuestion: params })
  }

  async updateRequirementQuestion(id: string, params: IRequirementQuestionParams) {
    return this.client.put<IRequirementQuestionResponse>(`/requirement_questions/${id}`, {
      requirementQuestion: params,
    })
  }

  async archiveRequirementQuestion(id: string) {
    return this.client.delete<IRequirementQuestionResponse>(`/requirement_questions/${id}`)
  }

  async restoreRequirementQuestion(id: string) {
    return this.client.post<IRequirementQuestionResponse>(`/requirement_questions/${id}/restore`)
  }

  async updateRequirementBlock(id: string, params: Partial<IRequirementBlockParams>) {
    return this.client.put<IRequirementBlockResponse>(`/requirement_blocks/${id}`, { requirementBlock: params })
  }

  async archiveRequirementBlock(id: string) {
    return this.client.delete<IRequirementBlockResponse>(`/requirement_blocks/${id}`)
  }

  async restoreRequirementBlock(id: string) {
    return this.client.post<IRequirementBlockResponse>(`/requirement_blocks/${id}/restore`)
  }

  async updateProfile(params) {
    return this.client.patch<ApiResponse<IUser>>("/profile", { user: params })
  }

  async destroyUser(id) {
    return this.client.delete<ApiResponse<IUser>>(`/users/${id}`)
  }

  async restoreUser(id) {
    return this.client.patch<ApiResponse<IUser>>(`/users/${id}/restore`)
  }

  async acceptEULA(userId: string) {
    return this.client.patch<ApiResponse<IUser>>(`/users/${userId}/accept_eula`)
  }

  async getEULA() {
    return this.client.get("/end_user_license_agreement")
  }

  async searchTags(params: Partial<ITagSearchParams>) {
    return this.client.post<string[]>(`/tags/search`, { search: params })
  }

  async fetchAutoComplianceModuleConfigurations() {
    return this.client.get<ApiResponse<TAutoComplianceModuleConfigurations>>(
      "/requirement_blocks/auto_compliance_module_configurations"
    )
  }

  async updatePermitApplication(id, params, review?: boolean) {
    return this.client.patch<ApiResponse<IPermitApplication>>(`/permit_applications/${id}`, {
      permitApplication: params,
      review,
    })
  }

  async updateRevisionRequests(id, params: IRevisionRequestForm) {
    return this.client.patch<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/revision_requests`, {
      submissionVersion: params,
    })
  }

  async uploadRevisionFulfillment(
    id: string,
    supportingDocumentsAttributes: Array<{
      id?: string
      revisionRequestId: string
      _destroy?: boolean
      file?: { id: string; storage: string; metadata: { size: number; filename: string; mimeType: string } }
    }>
  ) {
    return this.client.patch<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/upload_supporting_document`, {
      permitApplication: { supportingDocumentsAttributes },
    })
  }

  async updatePermitApplicationVersion(id) {
    return this.client.patch<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/update_version`)
  }

  async archivePermitApplication(id: string) {
    return this.client.delete<ApiResponse<IPermitApplication>>(`/permit_applications/${id}`)
  }

  async restorePermitApplication(id: string) {
    return this.client.post<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/restore`)
  }

  async assignCollaboratorToPermitApplication(
    permitApplicationId: string,
    params: {
      collaboratorId: string
      collaboratorType: ECollaboratorType
      assignedRequirementBlockId?: string
    }
  ) {
    return this.client.post<ApiResponse<IPermitCollaboration>>(
      `/permit_applications/${permitApplicationId}/permit_collaborations`,
      {
        permitCollaboration: params,
      }
    )
  }

  async removeCollaboratorCollaborationsFromPermitApplication(
    permitApplicationId: string,
    {
      collaboratorId,
      collaboratorType,
    }: {
      collaboratorId: string
      collaboratorType: ECollaboratorType
    }
  ) {
    return this.client.delete<ApiResponse<IPermitCollaboration>>(
      `/permit_applications/${permitApplicationId}/permit_collaborations/remove_collaborator_collaborations`,
      {
        collaboratorId,
        collaboratorType,
      }
    )
  }

  async createOrUpdatePermitBlockStatus(
    permitApplicationId: string,
    {
      requirementBlockId,
      status,
      collaborationType,
    }: {
      requirementBlockId: string
      status: EPermitBlockStatus
      collaborationType: ECollaborationType
    }
  ) {
    return this.client.post<ApiResponse<IPermitCollaboration>>(
      `/permit_applications/${permitApplicationId}/permit_block_status`,
      {
        requirementBlockId,
        status,
        collaborationType,
      }
    )
  }

  async unassignPermitCollaboration(id: string) {
    return this.client.delete<ApiResponse<IPermitCollaboration>>(`/permit_collaborations/${id}`)
  }

  async reinvitePermitCollaboration(permitCollaborationId: string) {
    return this.client.post<ApiResponse<IPermitCollaboration>>(
      `/permit_collaborations/${permitCollaborationId}/reinvite`
    )
  }

  async generatePermitApplicationMissingPdfs(id: string) {
    return this.client.post<IApiResponse<{ reportGenerationIssues: IReportGenerationIssue[] }, {}>>(
      `/permit_applications/${id}/generate_missing_pdfs`
    )
  }

  async downloadSupportingDocumentsZip(id: string, supportingDocumentIds: string[]) {
    return this.client.post<IApiResponse<{ requestId: string }, {}>>(
      `/permit_applications/${id}/download_supporting_documents_zip`,
      { supportingDocumentIds }
    )
  }

  async updateSubmitterNote(id: string, submitterNote: string) {
    return this.client.patch<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/submitter_note`, {
      permitApplication: { submitterNote },
    })
  }

  async updateSubmitter(id: string, submitterMembershipId: string | null) {
    return this.client.patch<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/submitter`, {
      permitApplication: { submitterMembershipId },
    })
  }

  async fetchProjectGrants(permitApplicationId: string) {
    return this.client.get<IApiResponse<IProjectGrant[], {}>>(
      `/permit_applications/${permitApplicationId}/project_grants`
    )
  }

  async createProjectGrant(
    permitApplicationId: string,
    grant: { membershipId: string; kind: EProjectGrantKind; requirementBlockId?: string | null }
  ) {
    return this.client.post<IApiResponse<IProjectGrant, {}>>(
      `/permit_applications/${permitApplicationId}/project_grants`,
      { grant }
    )
  }

  async destroyProjectGrant(permitApplicationId: string, id: string) {
    return this.client.delete<IApiResponse<null, {}>>(
      `/permit_applications/${permitApplicationId}/project_grants/${id}`
    )
  }

  async submitPermitApplication(id, params) {
    return this.client.post<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/submit`, {
      permitApplication: params,
    })
  }

  async retriggerPermitApplicationWebhook(id: string) {
    return this.client.post<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/retrigger_submission_webhook`)
  }

  async finalizeRevisionRequests(id) {
    return this.client.post<ApiResponse<IPermitApplication>>(`/permit_applications/${id}/revision_requests/finalize`)
  }

  async fetchRequirementTemplates(params?: TSearchParams<ERequirementTemplateSortFields>) {
    return this.client.post<IRequirementTemplateResponse>(`/requirement_templates/search`, params)
  }

  async fetchRequirementTemplatesForFilter(params?: { permitProjectId?: string; jurisdictionId?: string }) {
    return this.client.get<IOptionResponse>(`/requirement_templates/for_filter`, params)
  }

  async fetchRequirementTemplate(id: string) {
    return this.client.get<IApiResponse<IRequirementTemplate, {}>>(`/requirement_templates/${id}`)
  }

  async fetchExplainer(requirementTemplateId: string) {
    return this.client.get<IApiResponse<IExplainer | null, TExplainerMeta>>(
      `/requirement_templates/${requirementTemplateId}/explainer`
    )
  }

  async saveExplainer(requirementTemplateId: string, explainer: IExplainerParams) {
    return this.client.patch<IApiResponse<IExplainer | null, TExplainerMeta>>(
      `/requirement_templates/${requirementTemplateId}/explainer`,
      { explainer }
    )
  }

  async fetchJurisdictionExplainer(requirementTemplateId: string, jurisdictionId: string) {
    return this.client.get<IApiResponse<IJurisdictionExplainer | null, {}>>(
      `/requirement_templates/${requirementTemplateId}/jurisdiction_explainers/${jurisdictionId}`
    )
  }

  async saveJurisdictionExplainer(
    requirementTemplateId: string,
    jurisdictionId: string,
    jurisdictionExplainer: { localContextHtml: string }
  ) {
    return this.client.patch<IApiResponse<IJurisdictionExplainer | null, {}>>(
      `/requirement_templates/${requirementTemplateId}/jurisdiction_explainers/${jurisdictionId}`,
      { jurisdictionExplainer }
    )
  }

  async createRequirementTemplate(params: TCreateRequirementTemplateFormData) {
    const requirementTemplateParams = { ...params, tagList: params.tags }
    return this.client.post<ApiResponse<IRequirementTemplate>>(`/requirement_templates`, {
      requirementTemplate: requirementTemplateParams,
    })
  }

  async updateRequirementTemplateJurisdictionAvailabilities(templateId: string, jurisdictionIds: string[]) {
    return this.client.post<ApiResponse<IRequirementTemplate>>(
      `/requirement_templates/${templateId}/jurisdiction_availabilities`,
      { jurisdictionIds }
    )
  }

  async copyRequirementTemplate(params?: ICopyRequirementTemplateFormData) {
    return this.client.post<ApiResponse<IRequirementTemplate>>(`/requirement_templates/copy`, {
      requirementTemplate: params,
    })
  }

  async updateRequirementTemplate(templateId: string, params: IRequirementTemplateUpdateParams) {
    const { tags, ...rest } = params
    const requirementTemplateParams = tags ? { ...rest, tagList: tags } : rest
    return this.client.put<ApiResponse<IRequirementTemplate>>(`/requirement_templates/${templateId}`, {
      requirementTemplate: requirementTemplateParams,
    })
  }

  // we send the versionDate as string instead of date as we want to strip off timezone info
  async scheduleRequirementTemplate(
    templateId: string,
    {
      requirementTemplate,
      versionDate,
      changeNotes,
    }: {
      requirementTemplate?: IRequirementTemplateUpdateParams
      versionDate: string
      changeNotes?: string
    }
  ) {
    const { tags, ...rest } = requirementTemplate ?? {}
    const requirementTemplateParams = requirementTemplate
      ? tags
        ? { ...rest, tagList: tags }
        : rest
      : requirementTemplate
    return this.client.post<ApiResponse<IRequirementTemplate>>(`/requirement_templates/${templateId}/schedule`, {
      requirementTemplate: requirementTemplateParams,
      versionDate,
      changeNotes,
    })
  }

  async forcePublishRequirementTemplate(
    templateId: string,
    requirementTemplate: IRequirementTemplateUpdateParams,
    changeNotes?: string
  ) {
    const { tags, ...rest } = requirementTemplate
    const requirementTemplateParams = tags ? { ...rest, tagList: tags } : rest
    return this.client.post<ApiResponse<IRequirementTemplate>>(
      `/requirement_templates/${templateId}/force_publish_now`,
      {
        requirementTemplate: requirementTemplateParams,
        changeNotes,
      }
    )
  }

  async fetchSiteOptions(address: string) {
    //fetch list of locations, returns siteIds (in some cases blank)
    return this.client.get<IOptionResponse>(`/geocoder/site_options`, { address })
  }

  async fetchGeocodedJurisdiction(siteId: string, pid: string = null, includeLtsaMatcher = false) {
    return this.client.get<IOptionResponse>(`/geocoder/jurisdiction`, {
      siteId,
      pid,
      includeLtsaMatcher,
    })
  }

  async fetchPids(siteId: string) {
    return this.client.get<ApiResponse<string>>(`/geocoder/pids`, { siteId })
  }

  async fetchSiteDetailsFromPid(pid: string) {
    return this.client.get<ApiResponse<string>>(`/geocoder/pid_details`, { pid })
  }

  async fetchPin(pin: string) {
    return this.client.get<ApiResponse<string>>(`/geocoder/pin`, { pin })
  }

  async destroyRequirementTemplate(id) {
    return this.client.delete<ApiResponse<IRequirementTemplate>>(`/requirement_templates/${id}`)
  }

  async restoreRequirementTemplate(id) {
    return this.client.patch<ApiResponse<IRequirementTemplate>>(`/requirement_templates/${id}/restore`)
  }

  async fetchTemplateVersions(
    status?: ETemplateVersionStatus,
    isPubliclyPreviewable?: boolean,
    jurisdictionId?: string
  ) {
    return this.client.get<ApiResponse<ITemplateVersion[]>>(`/template_versions`, {
      status,
      publiclyPreviewable: isPubliclyPreviewable,
      jurisdictionId,
    })
  }

  async fetchTemplateVersionCompare(templateVersionId: string, previousVersionId?: string) {
    const params = previousVersionId ? { previousVersionId } : {}

    return this.client.get<ApiResponse<ITemplateVersionDiff>>(
      `/template_versions/${templateVersionId}/compare_requirements`,
      params
    )
  }

  async fetchTemplateVersion(id: string) {
    return this.client.get<ApiResponse<ITemplateVersion>>(`/template_versions/${id}`)
  }

  async fetchJurisdictionTemplateVersionCustomization(templateId: string, jurisdictionId: string) {
    return this.client.get<ApiResponse<IJurisdictionTemplateVersionCustomization>>(
      `/template_versions/${templateId}/jurisdictions/${jurisdictionId}/jurisdiction_template_version_customization`
    )
  }

  async fetchIntegrationMapping(templateId: string, jurisdictionId: string) {
    return this.client.get<ApiResponse<IIntegrationMapping>>(
      `/template_versions/${templateId}/jurisdictions/${jurisdictionId}/integration_mapping`
    )
  }

  async updateIntegrationMapping(id: string, params: IIntegrationMappingUpdateParams) {
    return this.client.patch<ApiResponse<IIntegrationMapping>>(`/integration_mappings/${id}`, {
      integrationMapping: params,
    })
  }

  async createOrUpdateJurisdictionTemplateVersionCustomization(
    templateId: string,
    jurisdictionId: string,
    jurisdictionTemplateVersionCustomization: IJurisdictionTemplateVersionCustomizationForm
  ) {
    return this.client.post<ApiResponse<IJurisdictionTemplateVersionCustomization>>(
      `/template_versions/${templateId}/jurisdictions/${jurisdictionId}/jurisdiction_template_version_customization`,
      { jurisdictionTemplateVersionCustomization }
    )
  }

  async promoteJurisdictionTemplateVersionCustomization(templateId: string, jurisdictionId: string) {
    return this.client.post<ApiResponse<IJurisdictionTemplateVersionCustomization>>(
      `/template_versions/${templateId}/jurisdictions/${jurisdictionId}/jurisdiction_template_version_customization/promote`
    )
  }

  async unscheduleTemplateVersion(templateId: string) {
    return this.client.post<ApiResponse<ITemplateVersion>>(
      `requirement_templates/template_versions/${templateId}/unschedule`
    )
  }

  // ── Draft workflow API methods ──────────────────────────────────────

  async createDraft(templateId: string, params?: { assigneeId?: string; changeNotes?: string }) {
    return this.client.post<ApiResponse<IRequirementTemplate>>(
      `/requirement_templates/${templateId}/create_draft`,
      params
    )
  }

  async validateRequirementTemplateConfig(templateId: string) {
    return this.client.post<ApiResponse<unknown>>(`/requirement_templates/${templateId}/validate_config`)
  }

  async validateTemplateVersionConfig(templateVersionId: string) {
    return this.client.post<ApiResponse<unknown>>(`/template_versions/${templateVersionId}/validate_config`)
  }

  async discardDraft(templateVersionId: string) {
    return this.client.delete<ApiResponse<IRequirementTemplate>>(
      `/template_versions/${templateVersionId}/discard_draft`
    )
  }

  async promoteDraft(
    templateVersionId: string,
    params: {
      versionDate?: string
      changeNotes?: string
      changeSignificance?: string
      notificationScope?: string
      notifiedJurisdictionIds?: string[]
      sendAdvanceNotice?: boolean
      skipDateCheck?: boolean
    }
  ) {
    return this.client.post<ApiResponse<IRequirementTemplate>>(
      `/template_versions/${templateVersionId}/promote_draft`,
      params
    )
  }

  async restoreTemplateLayout(templateVersionId: string) {
    return this.client.post<ApiResponse<IRequirementTemplate>>(`/template_versions/${templateVersionId}/restore_layout`)
  }

  async restoreRequirementBlockFromVersion(templateVersionId: string, requirementBlockId: string) {
    return this.client.post<IApiResponse<IRequirementBlock, {}>>(
      `/template_versions/${templateVersionId}/restore_requirement_block`,
      { requirementBlockId }
    )
  }

  async shareDraft(templateVersionId: string) {
    return this.client.post<ApiResponse<ITemplateVersion>>(`/template_versions/${templateVersionId}/share_draft`)
  }

  async inviteDraftPreviewers(templateVersionId: string, emails: string[]) {
    return this.client.post<ApiResponse<ITemplateVersion>>(
      `/template_versions/${templateVersionId}/invite_draft_previewers`,
      { emails }
    )
  }

  async revokeTemplateVersionPreview(previewId: string) {
    return this.client.post<ApiResponse<ITemplateVersionPreview>>(
      `/template_version_previews/${previewId}/revoke_access`
    )
  }

  async unrevokeTemplateVersionPreview(previewId: string) {
    return this.client.post<ApiResponse<ITemplateVersionPreview>>(
      `/template_version_previews/${previewId}/unrevoke_access`
    )
  }

  async extendTemplateVersionPreview(previewId: string) {
    return this.client.post<ApiResponse<ITemplateVersionPreview>>(
      `/template_version_previews/${previewId}/extend_access`
    )
  }

  async togglePubliclyPreviewable(templateVersionId: string, publiclyPreviewable: boolean) {
    return this.client.patch<ApiResponse<ITemplateVersion>>(
      `/template_versions/${templateVersionId}/toggle_publicly_previewable`,
      { publiclyPreviewable }
    )
  }

  async fetchStandardizationPreviewTemplateVersions() {
    return this.client.get<
      ApiResponse<{
        publishedTemplateVersions: ITemplateVersion[]
        publiclyPreviewableTemplateVersions: ITemplateVersion[]
      }>
    >(`/template_versions/standardization_preview`)
  }

  // ── Draft feedback API methods ──────────────────────────────────────

  async fetchDraftFeedbacks(templateVersionId: string) {
    return this.client.get<ApiResponse<ITemplateVersionFeedback[]>>(`/template_versions/${templateVersionId}/feedbacks`)
  }

  async createDraftFeedback(templateVersionId: string, params: { body: string; sentiment?: string }) {
    return this.client.post<ApiResponse<ITemplateVersionFeedback>>(
      `/template_versions/${templateVersionId}/feedbacks`,
      params
    )
  }

  async resolveDraftFeedback(templateVersionId: string, feedbackId: string) {
    return this.client.post<ApiResponse<ITemplateVersionFeedback>>(
      `/template_versions/${templateVersionId}/feedbacks/${feedbackId}/resolve`
    )
  }

  async unresolveDraftFeedback(templateVersionId: string, feedbackId: string) {
    return this.client.post<ApiResponse<ITemplateVersionFeedback>>(
      `/template_versions/${templateVersionId}/feedbacks/${feedbackId}/unresolve`
    )
  }

  async fetchPart9StepCodes() {
    return this.client.get<ApiResponse<IStepCode[]>>("/part_9_building/step_codes")
  }

  async fetchPart9StepCode(id: string) {
    return this.client.get<ApiResponse<IPart9StepCode>>(`/part_9_building/step_codes/${id}`)
  }

  async searchStepCodes(params?: TSearchParams<EStepCodeSortFields>) {
    return this.client.post<ApiResponse<IStepCode[]>>("/step_codes/search", params)
  }

  async fetchPart9StepCodeSelectOptions() {
    return this.client.get<ApiResponse<{ selectOptions: IPart9ChecklistSelectOptions }>>(
      "/part_9_building/step_codes/select_options"
    )
  }

  // Removed legacy method createOrFindStepCodeForPermitApplication; Part 9 mirrors Part 3 creation now

  async deleteStepCode(id: string) {
    return this.client.delete<ApiResponse<IStepCode>>(`/step_codes/${id}`)
  }

  async archiveStepCode(id: string) {
    return this.client.delete<ApiResponse<IStepCode>>(`/step_codes/${id}`)
  }

  async restoreStepCode(id: string) {
    return this.client.patch<ApiResponse<IStepCode>>(`/step_codes/${id}/restore`)
  }

  async updateStepCode(
    id: string,
    data: Partial<{
      fullAddress: string
      pid: string
      referenceNumber: string
      title: string
      permitDate: string
      phase: string
      currentStage: string
      buildingCodeVersion: string
      jurisdictionId: string
      permitApplicationId: string
    }>
  ) {
    return this.client.patch<ApiResponse<IStepCode>>(`/step_codes/${id}`, { stepCode: data })
  }

  async downloadStepCodeSummaryCsv() {
    return this.client.get<BlobPart>(`/step_codes/download_step_code_summary_csv`)
  }

  async downloadStepCodeMetricsCsv(stepCodeType: EStepCodeType) {
    return this.client.get<BlobPart>(`/step_codes/download_step_code_metrics_csv`, { stepCodeType })
  }

  async fetchPreChecks(params?: TSearchParams<EPreCheckSortFields>) {
    return this.client.post<IApiResponse<IPreCheck[], IPageMeta>>(`/pre_checks/search`, params)
  }

  async fetchPreCheck(id: string) {
    return this.client.get<IApiResponse<IPreCheck, {}>>(`/pre_checks/${id}`)
  }

  async createPreCheck(params: Partial<IPreCheck>) {
    return this.client.post<IApiResponse<IPreCheck, {}>>(`/pre_checks`, { preCheck: params })
  }

  async updatePreCheck(id: string, params: Partial<IPreCheck>) {
    return this.client.patch<IApiResponse<IPreCheck, {}>>(`/pre_checks/${id}`, { preCheck: params })
  }

  async submitPreCheck(id: string) {
    return this.client.post<IApiResponse<IPreCheck, {}>>(`/pre_checks/${id}/submit`)
  }

  async markPreCheckAsViewed(id: string) {
    return this.client.patch<IApiResponse<IPreCheck, {}>>(`/pre_checks/${id}/mark_viewed`)
  }

  async getPreCheckPdfReportUrl(id: string) {
    return this.client.get<IApiResponse<{ pdfReportUrl: string }, {}>>(`/pre_checks/${id}/pdf_report_url`)
  }

  async downloadPreCheckUserConsentCsv() {
    return this.client.get<BlobPart>(`/pre_checks/download_pre_check_user_consent_csv`)
  }

  async fetchOverheatingCodes(params?: TSearchParams<any>) {
    return this.client.get<IApiResponse<IOverheatingCode[], IPageMeta>>(`/overheating_codes`, params)
  }

  async fetchOverheatingCode(id: string) {
    return this.client.get<IApiResponse<IOverheatingCode, {}>>(`/overheating_codes/${id}`)
  }

  async createOverheatingCode(params: Partial<IOverheatingCode>) {
    return this.client.post<IApiResponse<IOverheatingCode, {}>>(`/overheating_codes`, { overheatingCode: params })
  }

  async updateOverheatingCode(id: string, params: Partial<IOverheatingCode>) {
    return this.client.patch<IApiResponse<IOverheatingCode, {}>>(`/overheating_codes/${id}`, {
      overheatingCode: params,
    })
  }

  async archiveOverheatingCode(id: string) {
    return this.client.delete<IApiResponse<IOverheatingCode, {}>>(`/overheating_codes/${id}`)
  }

  async restoreOverheatingCode(id: string) {
    return this.client.patch<IApiResponse<IOverheatingCode, {}>>(`/overheating_codes/${id}/restore`)
  }

  async downloadApplicationMetricsCsv() {
    return this.client.get<BlobPart>(`/permit_applications/download_application_metrics_csv`)
  }

  async fetchPart9Checklist(id: string) {
    return this.client.get<ApiResponse<IPart9StepCodeChecklist>>(`/part_9_building/checklists/${id}`)
  }

  async fetchPart3Checklist(id: string) {
    return this.client.get<ApiResponse<IPart3StepCodeChecklist>>(`/part_3_building/checklists/${id}`)
  }

  async updatePart9Checklist(id: string, data: Partial<IPart9StepCodeChecklist>, options?: Record<string, any>) {
    return this.client.patch<ApiResponse<IPart9StepCodeChecklist>>(`/part_9_building/checklists/${id}`, {
      stepCodeChecklist: data,
      ...(options ?? {}),
    })
  }

  // HUB-5145: Reserved for future Mid-Construction/As-Built creation. This
  // creates a staged checklist envelope under an existing StepCode report family;
  // selection should then happen via currentStage or explicit route context.
  async createPart9Checklist(stepCodeId: string, data: Partial<IPart9StepCodeChecklist>) {
    return this.client.post<ApiResponse<IPart9StepCodeChecklist>>(
      `/part_9_building/step_codes/${stepCodeId}/checklists`,
      {
        stepCodeChecklist: data,
      }
    )
  }

  // importing IPart3StepCodeChecklist causes circular dependency typescript error
  async updatePart3Checklist(checklistId: string, checklist, options?: Record<string, any>) {
    return this.client.patch<ApiResponse<any>>(`/part_3_building/checklists/${checklistId}`, {
      checklist,
      ...(options ?? {}),
    })
  }

  async createPart3Checklist(stepCodeId: string, checklist) {
    return this.client.post<ApiResponse<any>>(`/part_3_building/step_codes/${stepCodeId}/checklists`, {
      checklist,
    })
  }

  async fetchSiteConfiguration() {
    return this.client.get<ApiResponse<ISiteConfigurationStore>>(`/site_configuration`, {})
  }

  async fetchExternalApiKeys(jurisdictionId: string) {
    return this.client.get<ApiResponse<IExternalApiKey[]>>(`/external_api_keys/`, { jurisdictionId })
  }

  async fetchExternalApiKey(externalApiKeyId: string) {
    return this.client.get<ApiResponse<IExternalApiKey>>(`/external_api_keys/${externalApiKeyId}`)
  }

  async createExternalApiKey(externalApiKey: IExternalApiKeyParams) {
    return this.client.post<ApiResponse<IExternalApiKey>>(`/external_api_keys/`, { externalApiKey })
  }

  async updateExternalApiKey(externalApiKeyId: string, externalApiKey: IExternalApiKeyParams) {
    return this.client.patch<ApiResponse<IExternalApiKey>>(`/external_api_keys/${externalApiKeyId}`, { externalApiKey })
  }

  async revokeExternalApiKey(externalApiKeyId: string) {
    return this.client.post<ApiResponse<IExternalApiKey>>(`/external_api_keys/${externalApiKeyId}/revoke`)
  }

  async updateSiteConfiguration(siteConfiguration) {
    return this.client.put<ApiResponse<ISiteConfigurationStore>>(`/site_configuration`, { siteConfiguration })
  }

  async updateJurisdictionEnrollments(servicePartner: string, jurisdictionIds: string[]) {
    return this.client.post<ApiResponse<any>>(`/site_configuration/update_jurisdiction_enrollments`, {
      servicePartner,
      jurisdictionIds,
    })
  }

  async fetchJurisdictionEnrollments(servicePartner: string) {
    return this.client.get<ApiResponse<any>>(`/site_configuration/jurisdiction_enrollments`, {
      servicePartner,
    })
  }

  async updateUser(id: string, user: IUser) {
    return this.client.patch<ApiResponse<IUser>>(`/users/${id}`, { user })
  }

  async fetchSuperAdmins() {
    return this.client.get<IOptionResponse>(`/users/super_admins`, {})
  }

  async createContact(params: TContactFormData) {
    return this.client.post<ApiResponse<IContact>>("/contacts", { contact: params })
  }

  async createSubmissionContact(params: { jurisdictionId: string; email: string; type: string }) {
    return this.client.post<ApiResponse<ISubmissionContact>>("/submission_contacts", { submissionContact: params })
  }

  async destroySubmissionContact(id: string) {
    return this.client.delete<ApiResponse<ISubmissionContact>>(`/submission_contacts/${id}`)
  }

  async resendSubmissionContactConfirmation(id: string) {
    return this.client.post<ApiResponse<ISubmissionContact>>(`/submission_contacts/${id}/resend_confirmation`)
  }

  async updateContact(id: string, params: TContactFormData) {
    return this.client.put<ApiResponse<IContact>>(`/contacts/${id}`, { contact: params })
  }

  async destroyContact(id: string) {
    return this.client.delete<ApiResponse<IContact>>(`/contacts/${id}`)
  }

  async downloadCustomizationJson(templateVersionId: string, jurisdictionId: string) {
    return this.client.get<BlobPart>(
      `/template_versions/${templateVersionId}/jurisdictions/${jurisdictionId}/download_customization_json`
    )
  }

  async downloadCustomizationCsv(templateVersionId: string, jurisdictionId: string) {
    return this.client.get<BlobPart>(
      `/template_versions/${templateVersionId}/jurisdictions/${jurisdictionId}/download_customization_csv`
    )
  }

  async copyJurisdictionTemplateVersionCustomization(
    templateVersionId: string,
    jurisdictionId: string,
    includeElectives: boolean,
    includeTips: boolean,
    fromNonFirstNations?: boolean,
    fromTemplateVersionId?: string
  ) {
    return this.client.post<ApiResponse<IJurisdictionTemplateVersionCustomization>>(
      `/template_versions/${templateVersionId}/jurisdictions/${jurisdictionId}/copy_jurisdiction_template_version_customization`,
      { includeElectives, includeTips, fromTemplateVersionId, fromNonFirstNations }
    )
  }

  async downloadRequirementSummaryCsv(templateVersionId: string) {
    return this.client.get<BlobPart>(`/template_versions/${templateVersionId}/download_requirement_summary_csv`)
  }

  async fetchNotifications(page: number) {
    return this.client.get<INotificationResponse>(`/notifications`, { page })
  }

  async resetLastReadNotifications() {
    return this.client.post(`/notifications/reset_last_read`)
  }

  async fetchCurrentUserAcceptedEulas() {
    return this.client.get<ApiResponse<IUser>>(`/users/current_user/license_agreements`)
  }

  async fetchPart3StepCode(id: string) {
    return this.client.get<ApiResponse<IPart3StepCode>>(`/part_3_building/step_codes/${id}`)
  }

  async createPart3StepCode(data: {
    permitApplicationId?: string
    permitProjectId?: string
    preConstructionChecklistAttributes: { sectionCompletionStatus: Record<string, any> }
  }) {
    if (data.permitApplicationId) {
      return this.client.post<ApiResponse<IStepCode>>(
        `/permit_applications/${data.permitApplicationId}/part_3_building/step_code`,
        { stepCode: data }
      )
    } else {
      return this.client.post<ApiResponse<IStepCode>>(`/part_3_building/step_codes`, { stepCode: data })
    }
  }

  async createPart9StepCode(data: {
    permitApplicationId?: string
    jurisdictionId?: string
    preConstructionChecklistAttributes?: any
    name?: string
  }) {
    if (data.permitApplicationId) {
      return this.client.post<ApiResponse<IStepCode>>(
        `/permit_applications/${data.permitApplicationId}/part_9_building/step_code`,
        { stepCode: data }
      )
    } else {
      return this.client.post<ApiResponse<IStepCode>>(`/part_9_building/step_codes`, { stepCode: data })
    }
  }

  async shareReportDocumentWithJurisdiction(reportDocumentId: string) {
    return this.client.post<ApiResponse<{ message: string }>>(
      `/report_documents/${reportDocumentId}/share_with_jurisdiction`
    )
  }

  async fetchReleaseNotes(params?: TSearchParams<EReleaseNoteSortFields>) {
    return this.client.post<ApiResponse<IReleaseNote[]>>(`/release_notes/search`, params)
  }

  async fetchReleaseNoteYears() {
    return this.client.get<ApiResponse<number[]>>(`/release_notes/years`)
  }

  async fetchReleaseNote(id: string) {
    return this.client.get<ApiResponse<IReleaseNote>>(`/release_notes/${id}`)
  }

  async fetchReleaseNoteViewerContext(id: string, params?: { perPage?: number }) {
    return this.client.get<ApiResponse<TReleaseNoteViewerContext>>(`/release_notes/${id}/viewer_context`, params)
  }

  async createReleaseNote(releaseNote: TReleaseNoteFormData) {
    return this.client.post<ApiResponse<IReleaseNote>>("/release_notes", { releaseNote })
  }

  async updateReleaseNote(id: string, releaseNote: TReleaseNoteFormData) {
    return this.client.patch<ApiResponse<IReleaseNote>>(`/release_notes/${id}`, { releaseNote })
  }

  async publishReleaseNote(id: string, releaseNote: TReleaseNoteFormData) {
    return this.client.patch<ApiResponse<IReleaseNote>>(`/release_notes/${id}/publish`, { releaseNote })
  }

  async fetchReportSummaries() {
    return this.client.get<IApiResponse<IReportSummary[], {}>>(`/reports`)
  }

  async fetchReport(key: string, range: string, subject?: string) {
    return this.client.get<IApiResponse<IReportPayload, {}>>(`/reports/${key}`, reportParams(range, subject))
  }

  async refreshReport(key: string, range: string, subject?: string) {
    return this.client.post<IApiResponse<IReportPayload, {}>>(`/reports/${key}/refresh`, reportParams(range, subject))
  }

  async downloadReportExport(key: string, range: string, subject?: string) {
    return this.client.get<BlobPart>(`/reports/${key}/export`, reportParams(range, subject))
  }
}

function reportParams(range: string, subject?: string) {
  return subject ? { range, subject } : { range }
}
