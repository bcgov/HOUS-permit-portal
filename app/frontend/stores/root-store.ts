import { makePersistable } from "mobx-persist-store"
import { IStateTreeNode, flow, protect, types, unprotect } from "mobx-state-tree"
import { createUserChannelConsumer } from "../channels/user_channel"
import { withEnvironment } from "../lib/with-environment"
import { CollaboratorStoreModel, ICollaboratorStore } from "./collaborator-store"
import { ContactStoreModel, IContactStore } from "./contact-store"
import { GeocoderStoreModel, IGeocoderStore } from "./geocoder-store"
import { HelpVideoStoreModel, IHelpVideoStore } from "./help-video-store"
import { IInfoDocumentStore, InfoDocumentStoreModel } from "./info-document-store"
import { IJurisdictionStore, JurisdictionStoreModel } from "./jurisdiction-store"
import { INoteStore, NoteStoreModel } from "./note-store"
import { INotificationStore, NotificationStoreModel } from "./notification-store"
import { IOverheatingCodeStore, OverheatingCodeStoreModel } from "./overheating-code-store"
import { IPermitApplicationStore, PermitApplicationStoreModel } from "./permit-application-store"
import { IPermitProjectStore, PermitProjectStoreModel } from "./permit-project-store"
import { IPreCheckStore, PreCheckStoreModel } from "./pre-check-store"
import { IProjectAuditStore, ProjectAuditStoreModel } from "./project-audit-store"
import { IProjectMeetingInboxStore, ProjectMeetingInboxStoreModel } from "./project-meeting-inbox-store"
import { IProjectMeetingStore, ProjectMeetingStoreModel } from "./project-meeting-store"
import { IProjectPeopleStore, ProjectPeopleStoreModel } from "./project-people-store"
import { IReleaseNoteStore, ReleaseNoteStoreModel } from "./release-note-store"
import { IReportStore, ReportStoreModel } from "./report-store"
import { IRequirementBlockStoreModel, RequirementBlockStoreModel } from "./requirement-block-store"
import { IRequirementQuestionStoreModel, RequirementQuestionStoreModel } from "./requirement-question-store"
import { IRequirementTemplateStoreModel, RequirementTemplateStoreModel } from "./requirement-template-store"
import { ISandboxStore, SandboxStoreModel } from "./sandbox-store"
import { ISessionStore, SessionStoreModel } from "./session-store"
import { ISiteConfigurationStore, SiteConfigurationStoreModel } from "./site-configuration-store"
import { IStepCodeStore, StepCodeStoreModel } from "./step-code-store"
import { ISubmissionInboxStore, SubmissionInboxStoreModel } from "./submission-inbox-store"
import { ITemplateCategoryStoreModel, TemplateCategoryStoreModel } from "./template-category-store"
import { ITemplateVersionPreviewStoreModel, TemplateVersionPreviewStoreModel } from "./template-version-preview-store"
import { ITemplateVersionStoreModel, TemplateVersionStoreModel } from "./template-version-store"
import { IUIStore, UIStoreModel } from "./ui-store"
import { IUserStore, UserStoreModel } from "./user-store"

export const RootStoreModel = types
  .model("RootStoreModel")
  .props({
    uiStore: types.optional(UIStoreModel, {}),
    sessionStore: types.optional(SessionStoreModel, {}),
    userStore: types.optional(UserStoreModel, {}),
    permitApplicationStore: types.optional(PermitApplicationStoreModel, {}),
    permitProjectStore: types.optional(PermitProjectStoreModel, {}),
    noteStore: types.optional(NoteStoreModel, {}),
    projectAuditStore: types.optional(ProjectAuditStoreModel, {}),
    preCheckStore: types.optional(PreCheckStoreModel, {}),
    projectMeetingStore: types.optional(ProjectMeetingStoreModel, {}),
    projectPeopleStore: types.optional(ProjectPeopleStoreModel, {}),
    projectMeetingInboxStore: types.optional(ProjectMeetingInboxStoreModel, {}),
    overheatingCodeStore: types.optional(OverheatingCodeStoreModel, {}),
    jurisdictionStore: types.optional(JurisdictionStoreModel, {}),
    requirementBlockStore: types.optional(RequirementBlockStoreModel, {}),
    requirementQuestionStore: types.optional(RequirementQuestionStoreModel, {}),
    requirementTemplateStore: types.optional(RequirementTemplateStoreModel, {}),
    templateVersionPreviewStore: types.optional(TemplateVersionPreviewStoreModel, {}),
    collaboratorStore: types.optional(CollaboratorStoreModel, {}),
    templateCategoryStore: types.optional(TemplateCategoryStoreModel, {}),
    templateVersionStore: types.optional(TemplateVersionStoreModel, {}),
    geocoderStore: types.optional(GeocoderStoreModel, {}),
    helpVideoStore: types.optional(HelpVideoStoreModel, {}),
    infoDocumentStore: types.optional(InfoDocumentStoreModel, {}),
    stepCodeStore: types.optional(StepCodeStoreModel, {}),
    siteConfigurationStore: types.optional(SiteConfigurationStoreModel, {}),
    contactStore: types.optional(ContactStoreModel, {}),
    notificationStore: types.optional(NotificationStoreModel, {}),
    sandboxStore: types.optional(SandboxStoreModel, {}),
    submissionInboxStore: types.optional(SubmissionInboxStoreModel, {}),
    releaseNoteStore: types.optional(ReleaseNoteStoreModel, {}),
    reportStore: types.optional(ReportStoreModel, {}),
  })
  .extend(withEnvironment())
  .volatile((self) => ({
    userChannelConsumer: null,
  }))
  .views((self) => ({}))
  .actions((self) => ({
    loadLocalPersistedData: flow(function* () {
      unprotect(self)
      // The path can hold an invite token. sessionStorage dies with the tab;
      // the old localStorage copy must not outlive that.
      localStorage.removeItem("SessionStore")
      yield makePersistable(self.sessionStore, {
        name: `SessionStore`,
        properties: ["afterLoginPath"],
        storage: sessionStorage,
      })
      // Persist hydrates props directly; re-run setter so unsafe paths are dropped
      self.sessionStore.setAfterLoginPath(self.sessionStore.afterLoginPath)
      yield makePersistable(self.uiStore, {
        name: `${self.userStore.currentUser?.id}-UIStore`,
        properties: ["currentlySelectedJurisdictionId"],
        storage: localStorage,
      })
      if (!self.userStore.currentUser?.isSuperAdmin || self.sandboxStore.temporarilyPersistingSandboxId) {
        yield makePersistable(self.sandboxStore, {
          name: `SandboxStore`,
          properties: ["currentSandboxId"],
          storage: localStorage,
        })
      } else {
        localStorage.removeItem("SandboxStore")
      }
      yield makePersistable(self.submissionInboxStore, {
        name: "SubmissionInboxStore",
        properties: ["viewMode", "displayMode", "collapsedColumns"],
        storage: localStorage,
      })
      yield makePersistable(self.stepCodeStore, {
        name: "StepCodeStore",
        properties: ["indexExitPath"],
        storage: sessionStorage,
      })
      self.stepCodeStore.setIndexExitPath(self.stepCodeStore.indexExitPath)
      protect(self)
    }),
    subscribeToUserChannel() {
      if (!self.userChannelConsumer && self.userStore.currentUser) {
        self.userChannelConsumer = createUserChannelConsumer(
          self.userStore.currentUser.id,
          self as unknown as IRootStore
        )
      }
    },
    disconnectUserChannel() {
      self.userChannelConsumer?.consumer?.disconnect()
    },
  }))
  .actions((self) => ({
    updatePath() {
      Object.values(self).forEach((store) => {
        // Check if the store exists and has a resetAll method
        if (store && typeof store.resetAll === "function") {
          store.syncWithUrl()
        }
      })
    },
    afterCreate() {
      // UI store is created before session store, so this cannot run from uiStore.afterCreate.
      self.uiStore.showQueryParamFlash()
      self.loadLocalPersistedData()
    },
  }))

export interface IRootStore extends IStateTreeNode {
  uiStore: IUIStore
  sessionStore: ISessionStore
  permitApplicationStore: IPermitApplicationStore
  permitProjectStore: IPermitProjectStore
  noteStore: INoteStore
  projectAuditStore: IProjectAuditStore
  preCheckStore: IPreCheckStore
  projectMeetingStore: IProjectMeetingStore
  projectPeopleStore: IProjectPeopleStore
  projectMeetingInboxStore: IProjectMeetingInboxStore
  overheatingCodeStore: IOverheatingCodeStore
  jurisdictionStore: IJurisdictionStore
  userStore: IUserStore
  requirementBlockStore: IRequirementBlockStoreModel
  requirementQuestionStore: IRequirementQuestionStoreModel
  requirementTemplateStore: IRequirementTemplateStoreModel
  templateVersionPreviewStore: ITemplateVersionPreviewStoreModel
  templateVersionStore: ITemplateVersionStoreModel
  geocoderStore: IGeocoderStore
  helpVideoStore: IHelpVideoStore
  infoDocumentStore: IInfoDocumentStore
  stepCodeStore: IStepCodeStore
  siteConfigurationStore: ISiteConfigurationStore
  contactStore: IContactStore
  notificationStore: INotificationStore
  collaboratorStore: ICollaboratorStore
  templateCategoryStore: ITemplateCategoryStoreModel
  sandboxStore: ISandboxStore
  submissionInboxStore: ISubmissionInboxStore
  releaseNoteStore: IReleaseNoteStore
  reportStore: IReportStore
  subscribeToUserChannel: () => void
  disconnectUserChannel: () => void
  loadLocalPersistedData: () => Promise<void>
  updatePath: (path: string) => void
}
