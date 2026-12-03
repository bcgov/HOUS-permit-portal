import { t } from "i18next"
import { Instance, applySnapshot, flow, types } from "mobx-state-tree"
import { withEnvironment } from "../lib/with-environment"
import { withRootStore } from "../lib/with-root-store"
import { EUserRoles } from "../types/enums"
import { ILicenseAgreement } from "../types/types"
import { convertToDate } from "../utils/utility-functions"
import { IJurisdiction, JurisdictionModel } from "./jurisdiction"

export const OMNIAUTH_PROVIDERS = {
  idir: "idir",
  bceid: "bceidboth",
  basicBceid: "bceidbasic",
  businessBceid: "bceidbusiness",
  bcsc: "digital-building-permit-5120",
} as const

export const UserModel = types
  .model("UserModel")
  .props({
    id: types.identifier,
    email: types.maybeNull(types.string),
    unconfirmedEmail: types.maybeNull(types.string),
    role: types.enumeration(Object.values(EUserRoles)),
    omniauthEmail: types.maybeNull(types.string),
    omniauthUsername: types.maybeNull(types.string),
    omniauthProvider: types.maybeNull(types.enumeration(Object.values(OMNIAUTH_PROVIDERS))),
    firstName: types.maybeNull(types.string),
    lastName: types.maybeNull(types.string),
    phoneNumber: types.maybeNull(types.string),
    certified: types.maybeNull(types.boolean),
    organization: types.maybeNull(types.string),
    jurisdictions: types.array(types.reference(types.late(() => JurisdictionModel))),
    createdAt: types.maybeNull(types.Date),
    jurisdictionMembershipCreatedAt: types.maybeNull(types.Date),
    confirmationSentAt: types.maybeNull(types.Date),
    confirmedAt: types.maybeNull(types.Date),
    discardedAt: types.maybeNull(types.Date),
    lastSignInAt: types.maybeNull(types.Date),
    eulaAccepted: types.maybeNull(types.boolean),
    invitedByEmail: types.maybeNull(types.string),
    department: types.maybeNull(types.string),
    preference: types.frozen<IPreference>(),
    invitedToJurisdiction: types.maybeNull(types.frozen<IJurisdiction>()),
    invitationPromotesExistingSubmitter: types.optional(types.boolean, false),
    licenseAgreements: types.maybeNull(types.frozen<ILicenseAgreement[]>()),
  })
  .extend(withRootStore())
  .extend(withEnvironment())
  .views((self) => ({
    get isSuperAdmin() {
      return self.role == EUserRoles.superAdmin
    },
    get isRegionalReviewManager() {
      return self.role == EUserRoles.regionalReviewManager
    },
    get isReviewManager() {
      return self.role == EUserRoles.reviewManager
    },
    get isManager() {
      return self.role == EUserRoles.regionalReviewManager || self.role == EUserRoles.reviewManager
    },
    get isReviewer() {
      return self.role == EUserRoles.reviewer
    },
    get isReviewStaff() {
      return (
        self.role == EUserRoles.reviewer ||
        self.role == EUserRoles.reviewManager ||
        self.role == EUserRoles.regionalReviewManager
      )
    },
    get isJurisdictionStaff() {
      return (
        self.role == EUserRoles.regionalReviewManager ||
        self.role == EUserRoles.reviewManager ||
        self.role == EUserRoles.reviewer ||
        self.role == EUserRoles.technicalSupport
      )
    },
    get isSubmitter() {
      return self.role == EUserRoles.submitter
    },
    get isTechnicalSupport() {
      return self.role == EUserRoles.technicalSupport
    },
    get isDiscarded() {
      return self.discardedAt !== null
    },
    get isUnconfirmed() {
      return self.confirmedAt == null
    },
    get name() {
      return self.firstName && self.lastName && `${self.firstName} ${self.lastName}`
    },
    get initials() {
      return self.firstName && self.lastName && `${self.firstName[0]}${self.lastName[0]}`.toUpperCase()
    },
    get jurisdiction(): IJurisdiction | undefined {
      return (
        self.jurisdictions.find((j) => j.id == self.rootStore.uiStore.currentlySelectedJurisdictionId) ||
        self.jurisdictions[0]
      )
    },
    get omniauthProviderLabel(): string | undefined {
      if (!self.omniauthProvider) return
      // Stored BCSC id is digital-building-permit-5120; the copy key is bcsc.
      const labelKey = self.omniauthProvider === OMNIAUTH_PROVIDERS.bcsc ? "bcsc" : self.omniauthProvider
      return t(`user.omniauthProviders.${labelKey}`)
    },
  }))
  .actions((self) => ({
    setLicenseAgreements(licenseAgreements: ILicenseAgreement[]) {
      self.licenseAgreements = licenseAgreements?.map((licenseAgreement) => ({
        ...licenseAgreement,
        acceptedAt: convertToDate(licenseAgreement.acceptedAt),
      }))
    },
  }))
  .actions((self) => ({
    destroy: flow(function* (): Generator<Promise<unknown>, boolean | undefined> {
      const response = yield self.environment.api.destroyUser(self.id)
      if (response.ok) applySnapshot(self, response.data.data)
      return response.ok
    }),
    restore: flow(function* (): Generator<Promise<unknown>, boolean | undefined> {
      const response = yield self.environment.api.restoreUser(self.id)
      if (response.ok) applySnapshot(self, response.data.data)
      return response.ok
    }),
    changeRole: flow(function* (): Generator<Promise<unknown>, boolean | undefined> {
      let newRole = null
      if (self.role === EUserRoles.reviewManager) {
        newRole = EUserRoles.reviewer
      } else if (self.role === EUserRoles.reviewer) {
        newRole = EUserRoles.reviewManager
      } else if (self.role === EUserRoles.technicalSupport) {
        newRole = EUserRoles.reviewer
      } else {
        return
      }

      const response = yield self.environment.api.updateUser(self.id, { role: newRole })
      if (response.ok) applySnapshot(self, response.data.data)
      return response.ok
    }),
    acceptEULA: flow(function* (): Generator<Promise<unknown>, boolean | undefined> {
      const response = yield self.environment.api.acceptEULA(self.id)
      if (response.ok) {
        self.rootStore.userStore.mergeUpdate(response.data.data, "usersMap")
      }
      return response.ok
    }),
    fetchAcceptedEulas: flow(function* (): Generator<Promise<unknown>, boolean | undefined> {
      const response = yield self.environment.api.fetchCurrentUserAcceptedEulas()

      if (response.ok) {
        const licenseAgreements = response.data.data?.licenseAgreements

        Array.isArray(licenseAgreements) && self.setLicenseAgreements(licenseAgreements)
      }

      return response.ok
    }),
    acceptInvitation: flow(function* (invitationToken: string): Generator<Promise<unknown>, boolean | undefined> {
      const response = yield self.environment.api.acceptInvitation(self.id, { invitationToken })
      if (response.ok) {
        self.rootStore.userStore.mergeUpdate(response.data.data, "usersMap")
      }
      return response.ok
    }),
    resendConfirmation: flow(function* (): Generator<Promise<unknown>, boolean | undefined> {
      const response = yield self.environment.api.resendConfirmation(self.id)
      if (response.ok) {
        self.rootStore.userStore.mergeUpdate(response.data.data, "usersMap")
      }
      return response.ok
    }),
    reinvite: flow(function* (): Generator<Promise<unknown>, boolean | undefined> {
      const response = yield self.environment.api.reinviteUser(self.id)
      if (response.ok) {
        self.rootStore.userStore.mergeUpdate(response.data.data, "usersMap")
      }
      return response.ok
    }),
  }))

export interface IUser extends Instance<typeof UserModel> {}

export interface IPreference {
  enableInAppNewTemplateVersionPublishNotification: boolean
  enableEmailNewTemplateVersionPublishNotification: boolean
  enableInAppCustomizationUpdateNotification: boolean

  enableInAppApplicationSubmissionNotification: boolean
  enableEmailApplicationSubmissionNotification: boolean
  enableInAppApplicationViewNotification: boolean
  enableEmailApplicationViewNotification: boolean
  enableInAppApplicationRevisionsRequestNotification: boolean
  enableEmailApplicationRevisionsRequestNotification: boolean
  enableInAppApplicationsAddedNotification: boolean
  enableEmailApplicationsAddedNotification: boolean

  enableInAppCollaborationNotification: boolean
  enableEmailCollaborationNotification: boolean

  enableInAppUnmappedApiNotification: boolean
  enableEmailUnmappedApiNotification: boolean

  enableInAppResourceReminderNotification: boolean
  enableEmailResourceReminderNotification: boolean

  enableInAppProjectMeetingSubmittedNotification: boolean
  enableEmailProjectMeetingSubmittedNotification: boolean

  enableInAppProjectMeetingScheduledNotification: boolean
  enableEmailProjectMeetingScheduledNotification: boolean
  enableInAppProjectMeetingRescheduledNotification: boolean
  enableEmailProjectMeetingRescheduledNotification: boolean
  enableInAppProjectMeetingNoteAddedNotification: boolean
  enableEmailProjectMeetingNoteAddedNotification: boolean
  enableInAppPreCheckSubmittedNotification: boolean
  enableEmailPreCheckSubmittedNotification: boolean
  enableInAppPreCheckCompletedNotification: boolean
  enableEmailPreCheckCompletedNotification: boolean
  enableInAppStepCodeReportNotification: boolean
  enableInAppFileUploadFailedNotification: boolean
  enableInAppReleaseNotePublishNotification: boolean
}
