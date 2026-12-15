import { t } from "i18next"
import { applySnapshot, cast, flow, getSnapshot, Instance, toGenerator, types } from "mobx-state-tree"
import * as R from "ramda"
import { withEnvironment } from "../lib/with-environment"
import { withRootStore } from "../lib/with-root-store"
import {
  ECollaborationType,
  ECollaboratorType,
  EPermitApplicationStatus,
  EPermitBlockStatus,
  EProjectGrantKind,
  ERequirementChangeAction,
  ERequirementType,
  ERevisionRequestType,
  EStepCodeChecklistStage,
} from "../types/enums"
import {
  ICompareRequirementsBoxData,
  ICompareRequirementsBoxDiff,
  IDigitalSealChecks,
  IDownloadableFile,
  IFormIOBlock,
  IFormJson,
  IPermitApplicationSelectiveZipReady,
  IPermitApplicationSupportingDocumentsUpdate,
  IProjectAccess,
  IReportGenerationIssue,
  ISubmissionData,
  ISubmissionVersion,
  ITemplateCustomization,
  ITemplateVersionDiff,
} from "../types/types"
import {
  combineChangeMarkers,
  combineCustomizations,
  combineDiff,
  combineRevisionAnnotations,
  combineRevisionButtons,
  highlightPublishedElectives,
  processFieldsForEphemeral,
  stampEditAccessLinks,
} from "../utils/formio-component-traversal"
import { injectOptionalElectivesButtons } from "../utils/view-optional-electives"

import { format } from "date-fns"
import { StepCodeModel } from "../stores/step-code-store"
import { compareSubmissionData } from "../utils/formio-helpers"
import { convertResourceArrayToRecord } from "../utils/utility-functions"
import { ICollaborator } from "./collaborator"
import { JurisdictionModel } from "./jurisdiction"
import { IPermitBlockStatus, PermitBlockStatusModel } from "./permit-block-status"
import { IPermitCollaboration, PermitCollaborationModel } from "./permit-collaboration"
import { ProjectGrantModel } from "./project-grant"
import { IRequirement } from "./requirement"
import { SandboxModel } from "./sandbox"
import { TemplateVersionModel } from "./template-version"
import { IUser, UserModel } from "./user"

export const PermitApplicationModel = types.snapshotProcessor(
  types
    .model("PermitApplicationModel", {
      id: types.identifier,
      nickname: types.maybeNull(types.string),
      number: types.string,
      fullAddress: types.maybeNull(types.string), // for now some seeds will not have this
      pin: types.maybeNull(types.string), // for now some seeds will not have this
      pid: types.maybeNull(types.string), // for now some seeds will not have this
      tags: types.optional(types.array(types.string), []),
      status: types.enumeration(Object.values(EPermitApplicationStatus)),
      submitter: types.maybeNull(types.maybe(types.reference(types.late(() => UserModel)))),
      createdBy: types.maybeNull(
        types.frozen<{ id: string; type: "User" | "Jurisdiction"; name: string; role?: string | null }>()
      ),
      jurisdiction: types.maybeNull(types.maybe(types.reference(types.late(() => JurisdictionModel)))),
      templateVersion: types.maybeNull(types.reference(types.late(() => TemplateVersionModel))),
      sandbox: types.maybeNull(types.reference(types.late(() => SandboxModel))),
      publishedTemplateVersion: types.maybeNull(types.reference(types.late(() => TemplateVersionModel))),
      formJson: types.maybeNull(types.frozen<IFormJson>()),
      submissionData: types.maybeNull(types.frozen<ISubmissionData>()),
      formattedComplianceData: types.maybeNull(types.frozen()),
      digitalSealChecks: types.optional(types.frozen<IDigitalSealChecks>(), { pendingCount: 0, failedCount: 0 }),
      formCustomizations: types.maybeNull(types.frozen<ITemplateCustomization>()),
      unseenElectiveFieldIds: types.optional(types.array(types.string), []),
      unseenCustomizationChangeId: types.maybeNull(types.string),
      submittedAt: types.maybeNull(types.Date),
      resubmittedAt: types.maybeNull(types.Date),
      revisionsRequestedAt: types.maybeNull(types.Date),
      issuedAt: types.maybeNull(types.Date),
      selectedTabIndex: types.optional(types.number, 0),
      createdAt: types.Date,
      updatedAt: types.Date,
      stepCode: types.maybeNull(types.reference(types.late(() => StepCodeModel))),
      stepCodeStage: types.maybeNull(
        types.enumeration<EStepCodeChecklistStage[]>(Object.values(EStepCodeChecklistStage))
      ),
      supportingDocuments: types.maybeNull(types.frozen<IDownloadableFile[]>()),
      allSubmissionVersionCompletedSupportingDocuments: types.maybeNull(types.frozen<IDownloadableFile[]>()),
      zipfileSize: types.maybeNull(types.number),
      zipfileName: types.maybeNull(types.string),
      zipfileUrl: types.maybeNull(types.string),
      selectiveZipResult: types.maybeNull(types.frozen<IPermitApplicationSelectiveZipReady>()),
      referenceNumber: types.maybeNull(types.string),
      missingPdfs: types.maybeNull(types.array(types.string)),
      reportGenerationIssues: types.optional(types.frozen<IReportGenerationIssue[]>(), []),
      isFullyLoaded: types.optional(types.boolean, false),
      submitterNeedsSharedContact: types.optional(types.boolean, false),
      isDirty: types.optional(types.boolean, false),
      isLoading: types.optional(types.boolean, false),
      usingCurrentTemplateVersion: types.maybeNull(types.boolean),
      templateVersionDisabledByJurisdiction: types.optional(types.boolean, false),
      requiresProjectMeeting: types.optional(types.boolean, false),
      hasActiveProjectMeeting: types.optional(types.boolean, false),
      activeProjectMeetingId: types.maybeNull(types.string),
      showingCompareAfter: types.optional(types.boolean, false),
      revisionMode: types.optional(types.boolean, false),
      diff: types.maybeNull(types.frozen<ITemplateVersionDiff>()),
      submissionVersions: types.array(types.frozen<ISubmissionVersion>()),
      selectedSubmissionVersion: types.maybeNull(types.frozen<ISubmissionVersion>()),
      permitCollaborationMap: types.map(PermitCollaborationModel),
      permitBlockStatusMap: types.map(PermitBlockStatusModel),
      projectGrantMap: types.map(ProjectGrantModel),
      isViewingPastRequests: types.optional(types.boolean, false),
      templateNickname: types.maybeNull(types.string),
      explainerPublished: types.optional(types.boolean, false),
      projectId: types.maybeNull(types.string),
      projectNumber: types.maybeNull(types.string),
      discardedAt: types.maybeNull(types.Date),
      inboxSortOrder: types.maybeNull(types.number),
      allowedManualTransitions: types.optional(types.array(types.string), []),
      daysInQueue: types.maybeNull(types.number),
      // Project list rows only. Full: any draft. Expanded: drafts they created.
      canArchiveDraft: types.optional(types.boolean, false),
      // This application, including a block or application grant.
      canOpen: types.optional(types.boolean, false),
      // Includes any whole-application grant. Managing access stays project-wide.
      currentUserAccess: types.maybeNull(types.frozen<IProjectAccess>()),
    })
    .extend(withEnvironment())
    .extend(withRootStore())
    .views((self) => ({
      get isDiscarded() {
        return !!self.discardedAt
      },
      get shortAddress() {
        return self.fullAddress?.split(",")[0]
      },
      get formattedDaysInQueue(): string {
        if (self.daysInQueue == null) return "—"
        return t("submissionInbox.daysInQueue", { count: self.daysInQueue })
      },
      get isStepCodeComplete() {
        return !!self.stepCode?.isStageComplete(self.stepCodeStage || EStepCodeChecklistStage.preConstruction)
      },
      get isNewDraft() {
        return self.status === EPermitApplicationStatus.newDraft
      },
      // Review staff cannot open a new draft unless the project has an active meeting.
      get isLockedForReviewStaff() {
        const user = self.rootStore.userStore.currentUser
        if (!user?.isReviewStaff || !this.isNewDraft) return false
        if (self.currentUserAccess?.viewApplication) return false
        if (self.hasActiveProjectMeeting) return false

        // REVIEW STAFF PROJECT MEMBER TODO: a member who is also review staff
        // opens drafts as a member. Review staff are not project members. If
        // they can be, drafts need an explicit rule against the inbox. See
        // ProjectMembershipPolicy#show_invitation?.
        const project = self.rootStore.permitProjectStore.currentPermitProject
        if (
          project?.id === self.projectId &&
          (project.currentUserAccess?.viewApplication || project.hasActiveProjectMeeting)
        )
          return false
        return true
      },
      get isDraft() {
        return (
          self.status === EPermitApplicationStatus.newDraft ||
          self.status === EPermitApplicationStatus.revisionsRequested
        )
      },
      get isSubmitted() {
        return (
          self.status === EPermitApplicationStatus.newlySubmitted ||
          self.status === EPermitApplicationStatus.resubmitted ||
          self.status === EPermitApplicationStatus.inReview ||
          self.status === EPermitApplicationStatus.approved ||
          self.status === EPermitApplicationStatus.issued ||
          self.status === EPermitApplicationStatus.withdrawn
        )
      },
      get isInReview() {
        return self.status === EPermitApplicationStatus.inReview
      },
      get isReviewReadOnly() {
        return this.isSubmitted && self.status !== EPermitApplicationStatus.inReview
      },
      get isRevisionsRequested() {
        return self.status === EPermitApplicationStatus.revisionsRequested
      },
      get isResubmitted() {
        return self.status === EPermitApplicationStatus.resubmitted
      },
      get isEphemeral() {
        return self.status === EPermitApplicationStatus.ephemeral
      },
      get sortedSubmissionVersions() {
        return self.submissionVersions.slice().sort((a, b) => b.createdAt - a.createdAt)
      },
      get permitBlockStatuses() {
        return Array.from(self.permitBlockStatusMap.values())
      },
    }))
    .views((self) => ({
      getRequirementBlockIdToStatusMap() {
        return self.permitBlockStatuses.reduce((acc, permitBlockStatus) => {
          acc[permitBlockStatus.requirementBlockId] = permitBlockStatus
          return acc
        }, {})
      },

      get latestSubmissionVersion() {
        if (self.submissionVersions?.length === 0) {
          return null
        }
        return self.sortedSubmissionVersions[0]
      },
    }))
    .views((self) => ({
      getPermitBlockStatus(requirementBlockId: string) {
        return self.getRequirementBlockIdToStatusMap()[requirementBlockId]
      },
      get previousSubmissionVersion() {
        if (self.submissionVersions.length <= 1) {
          return null
        }
        return self.sortedSubmissionVersions[1]
      },
      get previousToSelectedSubmissionVersion() {
        if (!self.selectedSubmissionVersion) return null

        // Find the index of the selected version
        const selectedIndex = self.sortedSubmissionVersions.findIndex(
          (version) => version.createdAt === self.selectedSubmissionVersion?.createdAt
        )

        // Return the previous version if it exists
        return selectedIndex < self.sortedSubmissionVersions.length - 1
          ? self.sortedSubmissionVersions[selectedIndex + 1]
          : null
      },
      get latestRevisionRequests() {
        return (self.latestSubmissionVersion?.revisionRequests || []).slice().sort((a, b) => a.createdAt - b.createdAt)
      },
    }))
    .views((self) => ({
      get latestFieldRevisionRequests() {
        return self.latestRevisionRequests.filter(
          (request) => request.type !== ERevisionRequestType.SupportingDocumentRevisionRequest
        )
      },
      get latestSupportingDocumentRevisionRequests() {
        return self.latestRevisionRequests.filter(
          (request) => request.type === ERevisionRequestType.SupportingDocumentRevisionRequest
        )
      },
      get latestRequestPackageCount() {
        return (self.latestSubmissionVersion?.revisionRequests || []).length
      },
      get inboxEnabled() {
        return self.jurisdiction?.inboxEnabled && self.rootStore.siteConfigurationStore.inboxEnabled
      },
      get isDesignatedReviewerEnabled() {
        return self.jurisdiction.allowDesignatedReviewer
      },
    }))
    .views((self) => ({
      get pastSubmissionVersionOptions() {
        if (self.submissionVersions.length <= 1) return []

        const latestVersion = self.latestSubmissionVersion
        return self.submissionVersions
          .filter((submissionVersion) => submissionVersion.id !== latestVersion?.id)
          .map((submissionVersion) => ({
            label: format(submissionVersion.createdAt, "MMMM d, yyyy 'at' h:mma"),
            value: submissionVersion,
          }))
      },
      get isViewed() {
        return self.latestSubmissionVersion?.viewedAt
      },
      get viewedAt() {
        return self.latestSubmissionVersion?.viewedAt
      },
      get jurisdictionName() {
        return self.jurisdiction.name
      },
      get tagsOrNickname() {
        return self.tags?.length ? self.tags.join(" | ") : (self.templateNickname ?? "N/A")
      },
      get flattenedBlocks() {
        return self.formJson.components
          .reduce((acc, section) => {
            const blocks = section.components
            return acc.concat(blocks)
          }, [] as IFormIOBlock[])
          .filter((outNull) => outNull)
      },
      buildFormattedFormJson(forSubmitterEdit: boolean) {
        const clonedFormJson = R.clone(self.formJson)

        // Disable certain fields if this is an ephemeral preview
        const ephemeralProcessedFormJson = self.isEphemeral ? processFieldsForEphemeral(clonedFormJson) : clonedFormJson
        const revisionRequestsForAnnotations =
          self.revisionMode || self.isRevisionsRequested ? self.latestRevisionRequests : []
        const revisionAnnotatedFormJson = combineRevisionAnnotations(
          ephemeralProcessedFormJson,
          revisionRequestsForAnnotations
        )
        //merge the formattedComliance data.  This should trigger a form redraw when it is updated
        const complianceHintedFormJson = combineCustomizations(
          revisionAnnotatedFormJson,
          self.formCustomizations,
          self.formattedComplianceData,
          self.jurisdiction?.resources
        )
        const withPublishedElectives = self.rootStore.userStore.currentUser?.isReviewStaff
          ? complianceHintedFormJson
          : highlightPublishedElectives(complianceHintedFormJson, self.unseenElectiveFieldIds.slice())
        const diffColoredFormJson = combineDiff(withPublishedElectives, self.diff)
        const revisionRequestsToUse = self.isViewingPastRequests
          ? self.selectedSubmissionVersion?.revisionRequests
          : self.latestRevisionRequests
        let changedKeys = []
        if (self.isViewingPastRequests && self.selectedSubmissionVersion) {
          changedKeys = compareSubmissionData(
            self.previousToSelectedSubmissionVersion?.submissionData,
            self.selectedSubmissionVersion?.submissionData
          )
        } else if (self.previousSubmissionVersion) {
          changedKeys = compareSubmissionData(
            self.previousSubmissionVersion.submissionData,
            self.latestSubmissionVersion.submissionData
          )
        }
        const currentUser = self.rootStore.userStore.currentUser
        const submitterCanEditDraft = forSubmitterEdit && self.isDraft && !!self.currentUserAccess?.editApplication
        const disableRequirementFields = submitterCanEditDraft
          ? self.isViewingPastRequests
          : self.isSubmitted ||
            self.isViewingPastRequests ||
            (self.isRevisionsRequested && !!currentUser?.isReviewStaff)
        const changedMarkedFormJson = combineChangeMarkers(diffColoredFormJson, disableRequirementFields, changedKeys)
        // Review staff: buttons only after "View revision requests" (revisionMode).
        // The submitter always sees them while revisions are outstanding.
        const showRevisionButtons =
          self.revisionMode || (self.isRevisionsRequested && (!currentUser?.isReviewStaff || submitterCanEditDraft))
        const revisionModeFormJson = showRevisionButtons
          ? combineRevisionButtons(changedMarkedFormJson, self.isSubmitted, revisionRequestsToUse)
          : changedMarkedFormJson

        if (self.isEphemeral) {
          return injectOptionalElectivesButtons(revisionModeFormJson, t("templateVersionPreview.viewOptionalElectives"))
        }

        if (forSubmitterEdit && self.currentUserAccess?.manageApplicationAccess) {
          return stampEditAccessLinks(revisionModeFormJson, t("permitApplication.blockAccess.editAccess"))
        }

        return revisionModeFormJson
      },
      get reviewFormattedFormJson() {
        return this.buildFormattedFormJson(false)
      },
      get editFormattedFormJson() {
        return this.buildFormattedFormJson(true)
      },
      sectionKey(sectionId) {
        return `section${sectionId}`
      },
      blockKey(sectionId, blockId) {
        return `formSubmissionDataRSTsection${sectionId}|RB${blockId}`
      },
      get diffToInfoBoxData(): ICompareRequirementsBoxDiff | null {
        if (!self.diff) return null

        const mapFn = (req: IRequirement, action: ERequirementChangeAction): ICompareRequirementsBoxData => {
          return {
            label: t("requirementTemplate.compareAction", {
              requirementName: `${req.label}${req.elective ? ` (${t("requirementsLibrary.elective")})` : ""}`,
              action: t(`requirementTemplate.${action}`),
            }),
            class: `formio-component-${req.formJson.key}`,
            diffSectionLabel: req.diffSectionLabel,
          }
        }
        const addedErrorBoxData = self.diff.added.map((req) => mapFn(req, ERequirementChangeAction.added))
        const removedErrorBoxData = self.diff.removed.map((req) => mapFn(req, ERequirementChangeAction.removed))
        const changedErrorBoxData = self.diff.changed.map((req) => mapFn(req, ERequirementChangeAction.changed))
        return { added: addedErrorBoxData, removed: removedErrorBoxData, changed: changedErrorBoxData }
      },
    }))
    .views((self) => ({
      get formFormatKey() {
        return (
          (R.isNil(self.diff) ? `${self.templateVersion.id}` : `${self.templateVersion.id}-diff`) +
          (self.revisionMode ? "-revision" : "") +
          (self.selectedSubmissionVersion ? `-past-submission-version-${self.selectedSubmissionVersion.id}` : "") +
          (self.isViewingPastRequests ? "-past-requests" : "") +
          `-${self.status}`
        )
      },
      indexOfBlockId: (blockId: string) => {
        if (blockId === "formio-component-section-signoff-key") return self.flattenedBlocks.length - 1
        return self.flattenedBlocks.findIndex((block) => block.id === blockId)
      },
      getBlockClass(sectionId, blockId) {
        // 'formio-component-formSubmissionDataRSTsection61ba21b8-dc61-4a4a-9765-901cd4b53b3b|RBdc9d3ab2-fce8-40a0-ba94-14404c0c079b'
        return `formio-component-${blockId === "section-signoff-id" ? "section-signoff-key" : self.blockKey(sectionId, blockId)}`
      },
      get blockClasses() {
        return self.flattenedBlocks.map((b) => `formio-component-${b.key}`)
      },
      get revisionRequests() {
        return self.latestSubmissionVersion?.revisionRequests || []
      },
      getPermitCollaboration(collaborationId: string) {
        return self.permitCollaborationMap.get(collaborationId)
      },
      shouldShowApplicationDiff(isEditing: boolean) {
        if (self.status === EPermitApplicationStatus.ephemeral) return false
        return isEditing && (!self.usingCurrentTemplateVersion || self.showingCompareAfter)
      },
      get contacts() {
        // traverses the nest form json components
        // and collects the label for contact requirements
        const contactKeyToLabelMapping = R.pipe(
          R.prop("components"),
          R.chain(R.prop("components")),
          R.chain(R.prop("components")),
          R.reduce((acc, { id, key, title, components, label }) => {
            if (key.includes("multi_contact")) {
              const firstComponent = components[0]

              if (firstComponent) {
                acc[firstComponent.key] = firstComponent.label
              }
            }

            if (key.includes(ERequirementType.generalContact) || key.includes(ERequirementType.professionalContact)) {
              acc[key] = label
            }

            return acc
          }, {})
        )(self.formJson)
        // Convert each section's object into an array of [key, value] pairs
        const sectionsPairs = R.values(self.submissionData.data).map(R.toPairs)

        // Filters out non contact form components
        const getContactBlocks = (blocks) =>
          blocks.filter(
            (block) =>
              block[0].includes("multi_contact") ||
              block[0].includes(ERequirementType.generalContact) ||
              block[0].includes(ERequirementType.professionalContact)
          )

        const insertFullNameToContact = (contact: { firstName?: string; lastName?: string; name?: string }) => {
          contact.name = `${contact?.firstName ?? ""} ${contact?.lastName ?? ""}`.trim()
        }

        // Flatten one level of arrays to get a single array of [key, value] pairs
        const allContactFieldPairs = getContactBlocks(R.chain(R.identity, sectionsPairs))

        // single contact field value is not an array and they have each contact field input
        // as a separate value so we combine the individual field to an array of contact objects
        const singleContacts = Object.values(
          allContactFieldPairs
            .filter(([_key, val]) => !Array.isArray(val))
            .reduce((acc, [key, val]) => {
              const splitKey = key.split("|")
              // the end of the key is the contact input field name e.g. firstName, email etc.
              const fieldName = splitKey.pop()

              //  the rest of the key is the shared key path
              //  e.g. formSubmissionDataRSTsectioncId|RBId|owner_contact_block|multi_contact|general_contact
              const sharedKeyPath = splitKey.join("|")

              if (!(sharedKeyPath in acc)) {
                acc[sharedKeyPath] = {}
              }

              acc[sharedKeyPath][fieldName] = val

              if (!("title" in acc[sharedKeyPath])) {
                acc[sharedKeyPath].title = contactKeyToLabelMapping[sharedKeyPath]
              }

              return acc
            }, {})
        )

        singleContacts.forEach(insertFullNameToContact)

        const reformatContactObjectFromMultiContactSubmission = (contact: Record<string, string>) => {
          const formattedContactObject = {}

          Object.keys(contact).forEach((key) => {
            const splitKey = key.split("|")
            // the end of the key is the contact input field name e.g. firstName, email etc.
            const fieldName = splitKey.pop()

            formattedContactObject[fieldName] = contact[key]

            if (!("title" in formattedContactObject)) {
              const parentKey = splitKey.join("|")
              // sets the title form the parent field set
              formattedContactObject["title"] = contactKeyToLabelMapping[parentKey]
            }
          })

          insertFullNameToContact(formattedContactObject)

          return formattedContactObject
        }

        // multi contact field pairs value is an array, so we filter them out then
        // format all contacts into an array of contact objects
        const multiContacts = allContactFieldPairs
          .filter(([_key, val]) => Array.isArray(val))
          .reduce((acc, [parentKey, contactArray]) => {
            contactArray.forEach((unformattedContact) => {
              const formattedContact: Record<string, string> =
                reformatContactObjectFromMultiContactSubmission(unformattedContact)

              acc.push(formattedContact)
            })

            return acc
          }, [])

        //   returns a single array of all contacts
        return singleContacts.concat(multiContacts)
      },
    }))
    .views((self) => ({
      getCollaborations() {
        const collaborations = Array.from(self.permitCollaborationMap.values())
        return mutableSortPermitCollaborations(collaborations)
      },
    }))
    .views((self) => ({
      getCollaborationAssignees() {
        return self
          .getCollaborations()
          .filter((permitCollaboration) => permitCollaboration.collaboratorType === ECollaboratorType.assignee)
      },
      getCollaborationDelegatee() {
        return (
          self
            .getCollaborations()
            .find((permitCollaboration) => permitCollaboration.collaboratorType === ECollaboratorType.delegatee) ?? null
        )
      },
    }))
    .views((self) => ({
      get designatedReviewer() {
        return self.getCollaborationDelegatee()
      },
    }))
    .views((self) => ({
      get currentUserShouldSeeApplicationDiff() {
        return !!self.currentUserAccess?.editApplication
      },
      getCollaborationAssigneesByBlockIdMap() {
        return self.getCollaborationAssignees().reduce<Record<string, IPermitCollaboration[]>>((acc, collaboration) => {
          const blockId = collaboration.assignedRequirementBlockId

          if (!blockId) {
            return acc
          }

          if (!acc[blockId]) {
            acc[blockId] = []
          }

          acc[blockId].push(collaboration)

          return acc
        }, {})
      },
    }))
    .views((self) => ({
      getCollaborationAssigneesByBlockId(requirementBlockId: string) {
        return self.getCollaborationAssigneesByBlockIdMap()[requirementBlockId] ?? []
      },
      canUserSubmit(user: IUser) {
        if (!user) return false

        return !!self.currentUserAccess?.submitApplication
      },
      canUserManageCollaborators(user: IUser) {
        if (!user) return false

        return !self.isNewDraft && user.isReviewStaff
      },
      delegateeUser() {
        return self.getCollaborationDelegatee()?.collaborator?.user
      },
      getCollaborationUniqueUserCount() {
        return R.uniqBy((collaboration) => collaboration.collaborator.user.id, self.getCollaborations()).length
      },
    }))
    .views((self) => ({
      getSidebarAssigneesList() {
        const assignees = self.getCollaborationAssignees()

        return Object.values(
          assignees.reduce<
            Record<
              string,
              {
                collaborator: ICollaborator
                permitCollaborations: IPermitCollaboration[]
              }
            >
          >((acc, collaboration) => {
            const collaborator = collaboration.collaborator

            if (!(collaborator.id in acc)) {
              acc[collaborator.id] = {
                collaborator,
                permitCollaborations: [],
              }
            }

            acc[collaborator.id].permitCollaborations.push(collaboration)

            return acc
          }, {})
        )
      },
    }))
    .views((self) => ({
      get shouldShowDesignatedReviewerModal() {
        const { userStore } = self.rootStore
        const currentUser = userStore.currentUser

        const featureEnabled = self.jurisdiction.allowDesignatedReviewer

        const designatedReviewerCollaboration = self.designatedReviewer

        const designatedReviewerExists = !!designatedReviewerCollaboration?.collaborator?.user
        if (currentUser?.id === designatedReviewerCollaboration?.collaborator?.user?.id) {
          return false
        }

        return featureEnabled && designatedReviewerExists
      },
    }))
    .actions((self) => ({
      updatePermitCollaboration(permitCollaborationData: IPermitCollaboration) {
        if (permitCollaborationData.collaborator) {
          self.rootStore.collaboratorStore.mergeUpdate(permitCollaborationData.collaborator, "collaboratorMap")
        }

        self.permitCollaborationMap.put(permitCollaborationData)
      },
      updatePermitBlockStatus(permitBlockStatus: IPermitBlockStatus) {
        self.permitBlockStatusMap.put(permitBlockStatus)
      },
    }))
    .actions((self) => ({
      setRevisionMode(revisionMode: boolean) {
        self.revisionMode = revisionMode
      },
      setIsDirty(isDirty: boolean) {
        self.isDirty = isDirty
      },
      setSelectedSubmissionVersion(submissionVersion: ISubmissionVersion) {
        self.selectedSubmissionVersion = submissionVersion
      },
      resetDiff() {
        self.showingCompareAfter = false
        self.diff = null
      },
      setIsViewingPastRequests(isViewingPastRequests: boolean) {
        self.isViewingPastRequests = isViewingPastRequests
      },
      assignCollaborator: flow(function* (
        collaboratorId: string,
        collaboratorType: ECollaboratorType,
        assignedRequirementBlockId?: string
      ) {
        const response = yield self.environment.api.assignCollaboratorToPermitApplication(self.id, {
          collaboratorId,
          collaboratorType,
          assignedRequirementBlockId,
        })

        if (!response.ok) {
          return false
        }

        const { data: permitCollaboration } = response.data

        if (permitCollaboration.collaboratorType === ECollaboratorType.delegatee) {
          const existingDelegatee = self.designatedReviewer
          existingDelegatee && self.permitCollaborationMap.delete(existingDelegatee.id)
        }
        self.updatePermitCollaboration(permitCollaboration)

        return self.getPermitCollaboration(permitCollaboration.id)
      }),
      removeCollaboratorCollaborations: flow(function* (collaboratorId: string, collaboratorType: ECollaboratorType) {
        const response = yield self.environment.api.removeCollaboratorCollaborationsFromPermitApplication(self.id, {
          collaboratorId,
          collaboratorType,
        })

        if (response.ok) {
          self.getCollaborationAssignees().forEach((collaboration) => {
            collaboration.collaborator.id === collaboratorId && self.permitCollaborationMap.delete(collaboration.id)
          })
        }

        return response.ok
      }),
      reinvitePermitCollaboration: flow(function* (permitCollaborationId: string) {
        const response = yield self.environment.api.reinvitePermitCollaboration(permitCollaborationId)

        if (response.ok) {
          const { data: permitCollaboration } = response.data
          self.updatePermitCollaboration(permitCollaboration)
          return self.getPermitCollaboration(permitCollaboration.id)
        }

        return false
      }),
      createOrUpdatePermitBlockStatus: flow(function* (
        requirementBlockId: string,
        status: EPermitBlockStatus,
        collaborationType: ECollaborationType
      ) {
        const response = yield self.environment.api.createOrUpdatePermitBlockStatus(self.id, {
          requirementBlockId,
          status,
          collaborationType,
        })

        if (!response.ok) {
          return false
        }

        const { data: permitBlockStatus } = response.data

        self.updatePermitBlockStatus(permitBlockStatus)

        return self.permitBlockStatusMap.get(permitBlockStatus.id)
      }),
    }))
    .views((self) => ({
      get projectGrants() {
        return Array.from(self.projectGrantMap.values())
      },
      get grantedPeopleCount() {
        return new Set(Array.from(self.projectGrantMap.values()).map((grant) => grant.projectMembershipId)).size
      },
      grantsFor(membershipId: string) {
        return Array.from(self.projectGrantMap.values()).filter((grant) => grant.projectMembershipId === membershipId)
      },
    }))
    .actions((self) => ({
      __mergeUpdate: (resourceData) => {
        applySnapshot(self, preprocessPermitApplicationSnapshot(R.mergeLeft(resourceData, getSnapshot(self))))
      },
      setFormattedComplianceData(data: Record<string, any>) {
        self.formattedComplianceData = data
      },
      setDigitalSealChecks(data: IDigitalSealChecks) {
        if (data) self.digitalSealChecks = data
      },
      update: flow(function* ({ autosave, review, ...params }) {
        self.isLoading = true
        const response = yield self.environment.api.updatePermitApplication(self.id, params, review)
        if (response.ok) {
          const { data: permitApplication } = response.data
          if (!autosave) {
            self.rootStore.permitApplicationStore.mergeUpdate(permitApplication, "permitApplicationMap")
          }
          // Keep readiness current without replacing an in-progress autosaved form.
          if (permitApplication.digitalSealChecks) self.digitalSealChecks = permitApplication.digitalSealChecks
        }
        self.isLoading = false
        return response
      }),
      updateRevisionRequests: flow(function* (params) {
        self.isLoading = true
        const response = yield self.environment.api.updateRevisionRequests(self.id, params)
        if (response.ok) {
          const { data: permitApplication } = response.data

          self.rootStore.permitApplicationStore.mergeUpdate(
            { ...permitApplication, revisionMode: true },
            "permitApplicationMap"
          )
        }
        self.isLoading = false
        return response
      }),
      uploadRevisionFulfillment: flow(function* (supportingDocumentsAttributes) {
        const response = yield self.environment.api.uploadRevisionFulfillment(self.id, supportingDocumentsAttributes)
        if (response.ok) {
          const { data: permitApplication } = response.data
          const snapshot = getSnapshot(self)
          const fulfillmentUpdate = {
            ...permitApplication,
            formJson: snapshot.formJson,
            submissionData: snapshot.submissionData,
            selectedSubmissionVersion: snapshot.selectedSubmissionVersion,
            isViewingPastRequests: snapshot.isViewingPastRequests,
            revisionMode: snapshot.revisionMode,
            isDirty: snapshot.isDirty,
            selectedTabIndex: snapshot.selectedTabIndex,
            diff: snapshot.diff,
            showingCompareAfter: snapshot.showingCompareAfter,
          }
          self.rootStore.permitApplicationStore.mergeUpdate(fulfillmentUpdate, "permitApplicationMap")
        }
        return response
      }),
      fetchDiff: flow(function* () {
        const diffData = yield self.publishedTemplateVersion.fetchTemplateVersionCompare(self.templateVersion.id)
        self.diff = diffData.data
      }),
      updateVersion: flow(function* () {
        self.isLoading = true
        const retainedDiff = self.diff
        const response = yield self.environment.api.updatePermitApplicationVersion(self.id)
        if (response.ok) {
          const { data: permitApplication } = response.data
          self.rootStore.permitApplicationStore.mergeUpdate(permitApplication, "permitApplicationMap")
        }
        self.diff = retainedDiff
        self.showingCompareAfter = true
        self.isLoading = false
        return response
      }),
      assignExistingStepCode: flow(function* (stepCodeId: string) {
        // Since StepCode belongs_to PermitApplication, assign by updating the StepCode with permitApplicationId
        const response = yield self.environment.api.updateStepCode(stepCodeId, {
          permitApplicationId: self.id,
        })
        if (response.ok) {
          const { data: stepCode } = response.data
          self.rootStore.stepCodeStore.mergeUpdate(stepCode, "stepCodesMap")
          self.stepCode = cast(stepCode.id)
          self.rootStore.stepCodeStore.setCurrentStepCode(stepCode.id)
          if (!self.stepCodeStage && stepCode.currentStage) {
            self.stepCodeStage = stepCode.currentStage
          }
        }
        return response.ok
      }),
      updateSubmitterNote: flow(function* (submitterNote: string) {
        const response = yield self.environment.api.updateSubmitterNote(self.id, submitterNote)
        if (response.ok) {
          const { data: permitApplication } = response.data
          self.rootStore.permitApplicationStore.mergeUpdate(permitApplication, "permitApplicationMap")
        }
        return response
      }),
      updateSubmitter: flow(function* (membershipId: string | null) {
        const response = yield self.environment.api.updateSubmitter(self.id, membershipId)
        if (response.ok) {
          const { data: permitApplication } = response.data
          self.rootStore.permitApplicationStore.mergeUpdate(permitApplication, "permitApplicationMap")
        }
        return response.ok
      }),
      fetchProjectGrants: flow(function* () {
        const response = yield self.environment.api.fetchProjectGrants(self.id)
        if (!response.ok) return false

        const grants = response.data?.data ?? []
        self.projectGrantMap.clear()
        grants.forEach((grant) => self.projectGrantMap.put(grant))
        return true
      }),
      createProjectGrant: flow(function* (grant: {
        membershipId: string
        kind: EProjectGrantKind
        requirementBlockId?: string | null
      }) {
        const response = yield self.environment.api.createProjectGrant(self.id, grant)
        if (!response.ok || !response.data?.data) return false

        self.projectGrantMap.put(response.data.data)
        return true
      }),
      destroyProjectGrant: flow(function* (id: string) {
        const response = yield self.environment.api.destroyProjectGrant(self.id, id)
        if (!response.ok) return false

        self.projectGrantMap.delete(id)
        return true
      }),
      submit: flow(function* (params) {
        const response = yield self.environment.api.submitPermitApplication(self.id, params)
        if (response.data?.meta?.digitalSealChecks) self.digitalSealChecks = response.data.meta.digitalSealChecks
        if (response.ok) {
          const { data: permitApplication } = response.data
          self.rootStore.permitApplicationStore.mergeUpdate(permitApplication, "permitApplicationMap")
        }
        return response.ok
      }),
      finalizeRevisionRequests: flow(function* () {
        const response = yield self.environment.api.finalizeRevisionRequests(self.id)
        if (response.ok) {
          const { data: permitApplication } = response.data
          self.rootStore.permitApplicationStore.mergeUpdate(
            { revisionMode: true, ...permitApplication },
            "permitApplicationMap"
          )
        }
        return response.ok
      }),
      acknowledgePublishedElectives: flow(function* () {
        const customizationChangeId = self.unseenCustomizationChangeId
        if (!customizationChangeId) return
        yield self.environment.api.acknowledgePublishedElectives(self.id, customizationChangeId)
      }),
      markAsViewed: flow(function* () {
        const wasUnread = !self.isViewed
        const status = self.status
        const response = yield self.environment.api.viewPermitApplication(self.id)
        if (response.ok) {
          const { data: permitApplication } = response.data
          self.rootStore.permitApplicationStore.mergeUpdate(permitApplication, "permitApplicationMap")
          if (wasUnread) {
            self.rootStore.submissionInboxStore?.permitApplicationSearch?.adjustUnreadCountForColumn(status, -1)
            const currentProject = self.rootStore.permitProjectStore.currentPermitProject
            if (currentProject?.id === self.projectId) {
              currentProject.adjustUnreadCountForColumn(status, -1)
            }
          }
        }
        return response.ok
      }),
      markAsUnviewed: flow(function* () {
        const wasViewed = !!self.isViewed
        const status = self.status
        const response = yield self.environment.api.unviewPermitApplication(self.id)
        if (response.ok) {
          const { data: permitApplication } = response.data
          self.rootStore.permitApplicationStore.mergeUpdate(permitApplication, "permitApplicationMap")
          if (wasViewed) {
            self.rootStore.submissionInboxStore?.permitApplicationSearch?.adjustUnreadCountForColumn(status, 1)
            const currentProject = self.rootStore.permitProjectStore.currentPermitProject
            if (currentProject?.id === self.projectId) {
              currentProject.adjustUnreadCountForColumn(status, 1)
            }
          }
        }
        return response.ok
      }),

      setSelectedTabIndex: (index: number) => {
        self.selectedTabIndex = index
      },

      resetCompareAfter: () => {
        self.showingCompareAfter = false
      },
    }))
    .actions((self) => ({
      handleSocketSupportingDocsUpdate: (data: IPermitApplicationSupportingDocumentsUpdate) => {
        self.missingPdfs = cast(data.missingPdfs)
        self.reportGenerationIssues = data.reportGenerationIssues || []
        self.supportingDocuments = data.supportingDocuments
        self.allSubmissionVersionCompletedSupportingDocuments = data.allSubmissionVersionCompletedSupportingDocuments
        self.zipfileSize = data.zipfileSize
        self.zipfileName = data.zipfileName
        self.zipfileUrl = data.zipfileUrl
      },
      handleSocketSelectiveZipReady: (data: IPermitApplicationSelectiveZipReady) => {
        self.selectiveZipResult = data
      },
      clearSelectiveZipResult: () => {
        self.selectiveZipResult = null
      },
      generateMissingPdfs: flow(function* () {
        const response = yield self.environment.api.generatePermitApplicationMissingPdfs(self.id)
        if (response.ok) self.reportGenerationIssues = response.data?.data?.reportGenerationIssues || []
        return response.ok
      }),

      downloadSupportingDocumentsZip: flow(function* (supportingDocumentIds: string[]) {
        self.selectiveZipResult = null
        const response = yield* toGenerator(
          self.environment.api.downloadSupportingDocumentsZip(self.id, supportingDocumentIds)
        )
        if (!response.ok) return null

        return response.data?.data?.requestId ?? null
      }),

      unassignPermitCollaboration: flow(function* (collaborationId: string) {
        const response = yield self.environment.api.unassignPermitCollaboration(collaborationId)
        if (response.ok) {
          self.permitCollaborationMap.delete(collaborationId)
        }
        return response
      }),

      retriggerSubmissionWebhook: flow(function* () {
        const response = yield self.environment.api.retriggerPermitApplicationWebhook(self.id)
        return response
      }),

      archive: flow(function* () {
        const response = yield self.environment.api.archivePermitApplication(self.id)
        if (response.ok) {
          self.discardedAt = new Date()
        }
        return response.ok
      }),

      restore: flow(function* () {
        const response = yield self.environment.api.restorePermitApplication(self.id)
        if (response.ok) {
          self.discardedAt = null
        }
        return response.ok
      }),

      setInboxSortOrder(order: number) {
        self.inboxSortOrder = order
      },

      transitionStatus: flow(function* (targetStatus: string) {
        const oldStatus = self.status
        const isUnread = !self.isViewed
        const response = yield self.environment.api.transitionPermitApplicationStatus(self.id, targetStatus)
        if (response.ok) {
          const responseData = response.data.data
          const newStatus = responseData.status
          self.status = responseData.status
          self.allowedManualTransitions.replace(responseData.allowedManualTransitions || [])
          self.inboxSortOrder = responseData.inboxSortOrder ?? null
          self.rootStore.submissionInboxStore?.permitApplicationSearch?.adjustCountsForTransition(
            oldStatus,
            newStatus,
            isUnread
          )
          const currentProject = self.rootStore.permitProjectStore.currentPermitProject
          if (isUnread && currentProject?.id === self.projectId) {
            currentProject.moveUnreadCountBetweenColumns(oldStatus, newStatus)
          }
        }
        return response
      }),
    })),
  {
    preProcessor: preprocessPermitApplicationSnapshot,
  }
)

// put() runs this preprocessor. applySnapshot does not, so __mergeUpdate calls it too.
function preprocessPermitApplicationSnapshot(snapshot: any) {
  const processedSnapshot = { ...snapshot }

  if (Array.isArray(snapshot.permitCollaborations)) {
    processedSnapshot.permitCollaborationMap = convertResourceArrayToRecord(snapshot.permitCollaborations)
  }
  delete processedSnapshot.permitCollaborations

  if (Array.isArray(snapshot.permitBlockStatuses)) {
    processedSnapshot.permitBlockStatusMap = convertResourceArrayToRecord(snapshot.permitBlockStatuses)
  }
  delete processedSnapshot.permitBlockStatuses

  return processedSnapshot
}

export const reasonCodes = [
  "non_compliant",
  "conflicting_inaccurate",
  "insufficient_detail",
  "incorrect_format",
  "missing_documentation",
  "outdated",
  "inapplicable",
  "missing_signatures",
  "incorrect_calculations",
  "other",
]

function mutableSortPermitCollaborations(permitCollaborations: IPermitCollaboration[]) {
  return permitCollaborations.sort((a, b) => {
    return b.createdAt.getTime() - a.createdAt.getTime()
  })
}

export interface IPermitApplication extends Instance<typeof PermitApplicationModel> {}
