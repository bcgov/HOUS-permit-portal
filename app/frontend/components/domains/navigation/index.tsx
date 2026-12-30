import { Box } from "@chakra-ui/react"
import { observer } from "mobx-react-lite"
import React, { lazy, Suspense, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { BrowserRouter, Route, useLocation, useNavigate } from "react-router-dom"
import { useMatomoAuthFunnel } from "../../../hooks/use-matomo-auth-funnel"
import useSyncPathWithStore from "../../../hooks/use-sync-path-with-root-store"
import { useMst } from "../../../setup/root"
import { EFlashMessageStatus } from "../../../types/enums"
import { isSafeAppPath } from "../../../utils/utility-functions"
import { FlashMessage } from "../../shared/base/flash-message"
import { LoadingScreen } from "../../shared/base/loading-screen"
import { ObservedRoutes } from "../../shared/sentry/observed-routes"
import { EULAScreen } from "../onboarding/eula"
import { jurisdictionPaths } from "./jurisdiction-paths"
import {
  ConfigurationTarget,
  JurisdictionInfoRoute,
  LegacyJurisdictionRedirect,
  LegacyStaffRoute,
} from "./jurisdiction-routes"
import { MatomoSpaPageviews } from "./matomo-spa-pageviews"
import { NavBar } from "./nav-bar"
import { ProtectedRoute } from "./protected-route"
import { QaToolsPopout } from "./qa-tools-popout"

const ExternalApiKeysIndexScreen = lazy(() =>
  import("../external-api-key").then((module) => ({ default: module.ExternalApiKeysIndexScreen }))
)

const AdminInviteScreen = lazy(() =>
  import("../users/admin-invite-screen").then((module) => ({ default: module.AdminInviteScreen }))
)

const ExternalApiKeyModalSubRoute = lazy(() =>
  import("../external-api-key/external-api-key-modal-sub-route").then((module) => ({
    default: module.ExternalApiKeyModalSubRoute,
  }))
)

const NotFoundScreen = lazy(() =>
  import("../../shared/base/not-found-screen").then((module) => ({ default: module.NotFoundScreen }))
)

const EmailConfirmedScreen = lazy(() =>
  import("../authentication/email-confirmed-screen").then((module) => ({ default: module.EmailConfirmedScreen }))
)
const LoginScreen = lazy(() =>
  import("../authentication/login-screen").then((module) => ({ default: module.LoginScreen }))
)

const HomeScreen = lazy(() => import("../home").then((module) => ({ default: module.HomeScreen })))

const HelpVideosIndexScreen = lazy(() =>
  import("../help-videos").then((module) => ({ default: module.HelpVideosIndexScreen }))
)

const InfoDocumentsIndexScreen = lazy(() =>
  import("../info-documents").then((module) => ({ default: module.InfoDocumentsIndexScreen }))
)

const HelpVideoScreen = lazy(() =>
  import("../help-videos/help-video-screen").then((module) => ({ default: module.HelpVideoScreen }))
)

const StandardizationPreviewScreen = lazy(() =>
  import("../landing/standardization-preview-screen").then((module) => ({
    default: module.StandardizationPreviewScreen,
  }))
)
const PermitApplicationInfoScreen = lazy(() =>
  import("../requirement-template/screens/permit-application-info-screen").then((module) => ({
    default: module.PermitApplicationInfoScreen,
  }))
)

const ConfigurationManagementScreen = lazy(() =>
  import("../home/review-manager/configuration-management-screen").then((module) => ({
    default: module.ConfigurationManagementScreen,
  }))
)
const EnergyStepRequirementsScreen = lazy(() =>
  import("../home/review-manager/configuration-management-screen/energy-step-requirements-screen").then((module) => ({
    default: module.EnergyStepRequirementsScreen,
  }))
)
const Part9StepCodeConfigScreen = lazy(() =>
  import(
    "../home/review-manager/configuration-management-screen/energy-step-requirements-screen/part-9-step-code-config-screen"
  ).then((module) => ({
    default: module.Part9StepCodeConfigScreen,
  }))
)
const ClimateZonesScreen = lazy(() =>
  import(
    "../home/review-manager/configuration-management-screen/energy-step-requirements-screen/climate-zones-screen"
  ).then((module) => ({
    default: module.ClimateZonesScreen,
  }))
)
const Part3OccupancyOverviewScreen = lazy(() =>
  import(
    "../home/review-manager/configuration-management-screen/energy-step-requirements-screen/part-3-occupancy-overview-screen"
  ).then((module) => ({
    default: module.Part3OccupancyOverviewScreen,
  }))
)
const Part3OccupancyDetailScreen = lazy(() =>
  import(
    "../home/review-manager/configuration-management-screen/energy-step-requirements-screen/part-3-occupancy-detail-screen"
  ).then((module) => ({
    default: module.Part3OccupancyDetailScreen,
  }))
)
const ReviewManagerFeatureAccessScreen = lazy(() =>
  import("../home/review-manager/configuration-management-screen/feature-access-screen").then((module) => ({
    default: module.ReviewManagerFeatureAccessScreen,
  }))
)
const SubmissionsInboxSetupScreenLazy = lazy(() =>
  import("../home/review-manager/configuration-management-screen/submissions-inbox-setup-screen").then((module) => ({
    default: module.SubmissionsInboxSetupScreen,
  }))
)
const ResourcesScreenLazy = lazy(() =>
  import("../home/review-manager/configuration-management-screen/resources-screen").then((module) => ({
    default: module.ResourcesScreen,
  }))
)
const HelpVideosManagementScreen = lazy(() =>
  import("../super-admin/help-videos-management-screen").then((module) => ({
    default: module.HelpVideosManagementScreen,
  }))
)
const InfoDocumentsManagementScreen = lazy(() =>
  import("../super-admin/info-documents-management-screen").then((module) => ({
    default: module.InfoDocumentsManagementScreen,
  }))
)
const ReviewStaffMyJurisdictionAboutPageScreen = lazy(() =>
  import(
    "../home/review-manager/configuration-management-screen/feature-access-screen/my-jurisdiction-about-page"
  ).then((module) => ({
    default: module.myJurisdictionAboutPageScreen,
  }))
)

const DesignatedReviewerScreen = lazy(() =>
  import("../home/review-manager/configuration-management-screen/feature-access-screen/designated-reviewer").then(
    (module) => ({
      default: module.DesignatedReviewerScreen,
    })
  )
)

const ProjectMeetingsJurisdictionFeatureAccessScreen = lazy(() =>
  import("../home/review-manager/configuration-management-screen/feature-access-screen/project-meetings").then(
    (module) => ({
      default: module.ProjectMeetingsJurisdictionFeatureAccessScreen,
    })
  )
)

const JurisdictionIndexScreen = lazy(() =>
  import("../jurisdictions/index").then((module) => ({ default: module.JurisdictionIndexScreen }))
)
const JurisdictionStepCodeRequirementsScreen = lazy(() =>
  import("../jurisdictions/step-code-requirements-screen").then((module) => ({
    default: module.JurisdictionStepCodeRequirementsScreen,
  }))
)
const LimitedJurisdictionIndexScreen = lazy(() =>
  import("../jurisdictions/limited-jurisdiction-index-screen").then((module) => ({
    default: module.LimitedJurisdictionIndexScreen,
  }))
)
const NewJurisdictionScreen = lazy(() =>
  import("../jurisdictions/new-jurisdiction-screen").then((module) => ({ default: module.NewJurisdictionScreen }))
)
const PrivacyPolicyScreen = lazy(() =>
  import("../misc/privacy-policy-screen").then((module) => ({ default: module.PrivacyPolicyScreen }))
)
const CompareAccessLevelsScreen = lazy(() =>
  import("../misc/compare-access-levels-screen").then((module) => ({ default: module.CompareAccessLevelsScreen }))
)
const ReviewerWorkspaceScreen = lazy(() =>
  import("../jurisdictions/submission-inbox/reviewer-workspace-screen").then((module) => ({
    default: module.ReviewerWorkspaceScreen,
  }))
)
const InboxProjectDetailScreen = lazy(() =>
  import("../jurisdictions/submission-inbox/project-detail/inbox-project-detail-screen").then((module) => ({
    default: module.InboxProjectDetailScreen,
  }))
)
const JurisdictionUserIndexScreen = lazy(() =>
  import("../jurisdictions/users").then((module) => ({ default: module.JurisdictionUserIndexScreen }))
)
const EditJurisdictionScreen = lazy(() =>
  import("../jurisdictions/edit-jurisdiction-screen").then((module) => ({ default: module.EditJurisdictionScreen }))
)
const LandingScreen = lazy(() => import("../landing").then((module) => ({ default: module.LandingScreen })))
const ContactScreen = lazy(() => import("../misc/contact-screen").then((module) => ({ default: module.ContactScreen })))
const ProjectReadinessToolsIndexScreen = lazy(() =>
  import("../project-readiness-tools").then((module) => ({ default: module.ProjectReadinessToolsIndexScreen }))
)
const LettersOfAssuranceScreen = lazy(() =>
  import("../project-readiness-tools/letter-of-assurance").then((module) => ({
    default: module.LettersOfAssuranceScreen,
  }))
)
const LookUpStepCodesRequirementsForYourProjectScreen = lazy(() =>
  import("../project-readiness-tools/look-up-step-codes-requirements-for-your-project").then((module) => ({
    default: module.LookUpStepCodesRequirementsForYourProjectScreen,
  }))
)

const CheckDigitalSealsScreen = lazy(() =>
  import("../project-readiness-tools/check-digital-seals").then((module) => ({
    default: module.CheckDigitalSealsScreen,
  }))
)

const PreCheckInfoScreen = lazy(() =>
  import("../project-readiness-tools/pre-check-info-screen").then((module) => ({
    default: module.PreCheckInfoScreen,
  }))
)

const CheckStepCodeRequirementsScreen = lazy(() =>
  import("../project-readiness-tools/check-step-code-requirements").then((module) => ({
    default: module.CheckStepCodeRequirementsScreen,
  }))
)
const SelectStepCodeRequirementsScreen = lazy(() =>
  import("../project-readiness-tools/check-step-code-requirements/select-step-code-requirements-screen").then(
    (module) => ({
      default: module.SelectStepCodeRequirementsScreen,
    })
  )
)
const OnboardingChecklistPageForLgAdoptingScreen = lazy(() =>
  import("../onboarding/onboarding-checklist-page-for-lg-adopting-screen").then((module) => ({
    default: module.OnboardingChecklistPageForLgAdoptingScreen,
  }))
)
const PermitApplicationIndexScreen = lazy(() =>
  import("../permit-application").then((module) => ({ default: module.PermitApplicationIndexScreen }))
)
const ProjectDashboardScreen = lazy(() =>
  import("../permit-project").then((module) => ({ default: module.ProjectDashboardScreen }))
)
const NewPermitProjectScreen = lazy(() =>
  import("../permit-project/new-permit-project-screen").then((module) => ({ default: module.NewPermitProjectScreen }))
)
const PermitProjectScreen = lazy(() =>
  import("../permit-project/permit-project-screen").then((module) => ({ default: module.PermitProjectScreen }))
)
const AddPermitApplicationToProjectScreen = lazy(() =>
  import("../permit-project/add-permit-application-screen").then((module) => ({
    default: module.AddPermitApplicationToProjectScreen,
  }))
)
const AcceptProjectInvitationScreen = lazy(() =>
  import("../permit-project/accept-project-invitation-screen").then((module) => ({
    default: module.AcceptProjectInvitationScreen,
  }))
)
const EditPermitApplicationScreen = lazy(() =>
  import("../permit-application/edit-permit-application-screen").then((module) => ({
    default: module.EditPermitApplicationScreen,
  }))
)

// Disabled: New Permit Application screen removed
const ReviewPermitApplicationScreen = lazy(() =>
  import("../permit-application/review-permit-application-screen").then((module) => ({
    default: module.ReviewPermitApplicationScreen,
  }))
)
const SuccessfulSubmissionScreen = lazy(() =>
  import("../permit-application/successful-submission").then((module) => ({
    default: module.SuccessfulSubmissionScreen,
  }))
)
const NewRequirementTemplateScreen = lazy(() =>
  import("../requirement-template/new-requirement-template-screen").then((module) => ({
    default: module.NewRequirementTemplateScreen,
  }))
)
const EditRequirementTemplateScreen = lazy(() =>
  import("../requirement-template/screens/edit-requirement-template-screen").then((module) => ({
    default: module.EditRequirementTemplateScreen,
  }))
)
const JurisdictionDigitalPermitScreen = lazy(() =>
  import("../requirement-template/screens/jurisdiction-digital-permit-screen").then((module) => ({
    default: module.JurisdictionDigitalPermitScreen,
  }))
)
const JurisdictionEditDigitalPermitScreen = lazy(() =>
  import("../requirement-template/screens/jurisdiction-edit-digital-permit-screen").then((module) => ({
    default: module.JurisdictionEditDigitalPermitScreen,
  }))
)
const JurisdictionDigitalPermitSettingsScreen = lazy(() =>
  import("../requirement-template/screens/jurisdiction-digital-permit-settings-screen").then((module) => ({
    default: module.JurisdictionDigitalPermitSettingsScreen,
  }))
)
const JurisdictionPermitApplicationInfoEditScreen = lazy(() =>
  import("../requirement-template/screens/permit-application-info-screen").then((module) => ({
    default: module.JurisdictionPermitApplicationInfoEditScreen,
  }))
)
const JurisdictionApiMappingsSetupIndexScreen = lazy(() =>
  import("../requirement-template/screens/jurisdiction-api-mappings-setup-index-screen").then((module) => ({
    default: module.JurisdictionApiMappingsSetupIndexScreen,
  }))
)

const EditJurisdictionApiMappingScreen = lazy(() =>
  import("../requirement-template/screens/edit-jurisdiction-api-mapping-screen").then((module) => ({
    default: module.EditJurisdictionApiMappingScreen,
  }))
)

const RequirementTemplatesScreen = lazy(() =>
  import("../requirement-template/screens/requirement-template-screen").then((module) => ({
    default: module.RequirementTemplatesScreen,
  }))
)
const TemplateVersionScreen = lazy(() =>
  import("../requirement-template/screens/template-version-screen").then((module) => ({
    default: module.TemplateVersionScreen,
  }))
)
const TemplateVersionPreviewScreen = lazy(() =>
  import("../requirement-template/screens/template-version-preview-screen").then((module) => ({
    default: module.TemplateVersionPreviewScreen,
  }))
)

const ExportTemplatesScreen = lazy(() =>
  import("../jurisdictions/exports/export-templates-screen").then((module) => ({
    default: module.ExportTemplatesScreen,
  }))
)

const RequirementsLibraryScreen = lazy(() =>
  import("../requirements-library").then((module) => ({ default: module.RequirementsLibraryScreen }))
)
const QuestionBankScreen = lazy(() =>
  import("../question-bank").then((module) => ({ default: module.QuestionBankScreen }))
)
const Part9StepCodeForm = lazy(() =>
  import("../step-code/part-9").then((module) => ({ default: module.Part9StepCodeForm }))
)
const Part3StepCodeForm = lazy(() =>
  import("../step-code/part-3").then((module) => ({ default: module.Part3StepCodeForm }))
)
const PreCheckForm = lazy(() => import("../pre-check").then((module) => ({ default: module.PreCheckForm })))
const PreCheckViewer = lazy(() =>
  import("../pre-check/pre-check-viewer").then((module) => ({ default: module.PreCheckViewer }))
)
const OverheatingCodeForm = lazy(() =>
  import("../overheating-code").then((module) => ({ default: module.OverheatingCodeForm }))
)
const OverheatingCodeUnavailableScreen = lazy(() =>
  import("../overheating-code/unavailable-screen").then((module) => ({
    default: module.OverheatingCodeUnavailableScreen,
  }))
)

const SiteConfigurationManagementScreen = lazy(() =>
  import("../super-admin/site-configuration-management").then((module) => ({
    default: module.SiteConfigurationManagementScreen,
  }))
)
const SitewideMessageScreen = lazy(() =>
  import("../super-admin/site-configuration-management/sitewide-message-screen").then((module) => ({
    default: module.SitewideMessageScreen,
  }))
)
const HelpDrawerSetupScreen = lazy(() =>
  import("../super-admin/site-configuration-management/help-drawer-setup-screen").then((module) => ({
    default: module.HelpDrawerSetupScreen,
  }))
)

const RevisionReasonSetupScreen = lazy(() =>
  import("../super-admin/site-configuration-management/revision-reason-setup-screen").then((module) => ({
    default: module.RevisionReasonSetupScreen,
  }))
)

const AdminUserIndexScreen = lazy(() =>
  import("../super-admin/site-configuration-management/users-screen").then((module) => ({
    default: module.AdminUserIndexScreen,
  }))
)

const AdminGlobalFeatureAccessScreen = lazy(() =>
  import("../super-admin/site-configuration-management/global-feature-access").then((module) => ({
    default: module.AdminGlobalFeatureAccessScreen,
  }))
)

const ReleaseNotesManagementScreen = lazy(() =>
  import("../super-admin/site-configuration-management/release-notes-screen").then((module) => ({
    default: module.ReleaseNotesScreen,
  }))
)

const ReleaseNoteFormScreen = lazy(() =>
  import("../super-admin/site-configuration-management/release-note-form-screen").then((module) => ({
    default: module.ReleaseNoteFormScreen,
  }))
)

const ReleaseNotesScreen = lazy(() =>
  import("../release-notes/release-notes-screen").then((module) => ({
    default: module.ReleaseNotesScreen,
  }))
)

const AdminSubmissionInboxScreen = lazy(() =>
  import("../super-admin/site-configuration-management/submission-inbox").then((module) => ({
    default: module.AdminSubmissionInboxScreen,
  }))
)

const AdminDesignatedReviewerScreen = lazy(() =>
  import("../super-admin/site-configuration-management/designated-reviewer-screen").then((module) => ({
    default: module.AdminDesignatedReviewerScreen,
  }))
)

const CodeComplianceSetupScreen = lazy(() =>
  import("../super-admin/site-configuration-management/code-compliance-setup-screen").then((module) => ({
    default: module.CodeComplianceSetupScreen,
  }))
)

const QaToolsFeatureAccessScreen = lazy(() =>
  import("../super-admin/site-configuration-management/qa-tools-feature-access").then((module) => ({
    default: module.QaToolsFeatureAccessScreen,
  }))
)
const TemplateCategoriesScreen = lazy(() =>
  import("../super-admin/site-configuration-management/template-categories-screen").then((module) => ({
    default: module.TemplateCategoriesScreen,
  }))
)

const ProjectMeetingsFeatureAccessScreen = lazy(() =>
  import("../super-admin/site-configuration-management/project-meetings-feature-access").then((module) => ({
    default: module.ProjectMeetingsFeatureAccessScreen,
  }))
)

const OverheatingToolFeatureAccessScreen = lazy(() =>
  import("../super-admin/site-configuration-management/overheating-tool-feature-access").then((module) => ({
    default: module.OverheatingToolFeatureAccessScreen,
  }))
)

const ReportingScreen = lazy(() =>
  import("../super-admin/reporting/reporting-screen").then((module) => ({ default: module.ReportingScreen }))
)

const ReportScreen = lazy(() =>
  import("../super-admin/reporting/report-screen").then((module) => ({ default: module.ReportScreen }))
)

const ExportTemplateSummaryScreen = lazy(() =>
  import("../super-admin/reporting/export-template-summary-screen").then((module) => ({
    default: module.ExportTemplateSummaryScreen,
  }))
)

const StepCodeDataScreen = lazy(() =>
  import("../super-admin/reporting/step-code-data-screen").then((module) => ({
    default: module.StepCodeDataScreen,
  }))
)

const AcceptInvitationScreen = lazy(() =>
  import("../users/accept-invitation-screen").then((module) => ({ default: module.AcceptInvitationScreen }))
)
const InviteScreen = lazy(() => import("../users/invite-screen").then((module) => ({ default: module.InviteScreen })))
const ProfileScreen = lazy(() =>
  import("../users/profile-screen").then((module) => ({ default: module.ProfileScreen }))
)
const ProjectMeetingRequestScreen = lazy(() =>
  import("../project-meeting/project-meeting-request-screen").then((module) => ({
    default: module.ProjectMeetingRequestScreen,
  }))
)
const ProjectMeetingScreen = lazy(() =>
  import("../project-meeting/project-meeting-screen").then((module) => ({
    default: module.ProjectMeetingScreen,
  }))
)
const ProjectMeetingSentScreen = lazy(() =>
  import("../project-meeting/project-meeting-sent-screen").then((module) => ({
    default: module.ProjectMeetingSentScreen,
  }))
)
const RedirectScreen = lazy(() =>
  import("../../shared/base/redirect-screen").then((module) => ({ default: module.RedirectScreen }))
)

const Footer = lazy(() => import("../../shared/base/footer").then((module) => ({ default: module.Footer })))

export const Navigation = observer(() => {
  const { sessionStore, subscribeToUserChannel } = useMst()
  const { isLoggingOut } = sessionStore
  const { validateToken, isValidating } = sessionStore
  const { t } = useTranslation()

  useMatomoAuthFunnel()

  useEffect(() => {
    validateToken()
  }, [])

  if (isLoggingOut) return <LoadingScreen message={t("site.loggingOut")} />

  return (
    <BrowserRouter>
      <MatomoSpaPageviews />
      <Box pos="relative" w="full">
        <Box pos="absolute" top={0} zIndex="toast" w="full">
          <FlashMessage />
        </Box>
      </Box>
      <NavBar />
      <QaToolsPopout />

      {isValidating ? (
        <LoadingScreen message={t("site.validating")} />
      ) : (
        <Suspense fallback={<LoadingScreen />}>
          <AppRoutes />

          <Footer />
        </Suspense>
      )}
    </BrowserRouter>
  )
})

const AppRoutes = observer(() => {
  const rootStore = useMst()
  const { siteConfigurationStore, sessionStore, userStore, uiStore } = rootStore
  const { loggedIn, tokenExpired, resetAuth, afterLoginPath, setAfterLoginPath } = sessionStore
  const location = useLocation()
  const background = location.state && location.state.background

  const { currentUser } = userStore

  const navigate = useNavigate()
  const { t } = useTranslation()
  const { allowDesignatedReviewer, overheatingToolEnabled, projectMeetingsEnabled } = siteConfigurationStore
  if (currentUser === undefined) {
    console.log("AppRoutes: currentUser is undefined, rendering LoadingScreen.")
    return <LoadingScreen />
  }

  // Step 2: Safely derive booleans from currentUser. These default to false if currentUser is null.
  const isReviewStaff = currentUser ? currentUser.isReviewStaff : false
  const isReviewManager = currentUser ? currentUser.isReviewManager : false
  const isRegionalReviewManager = currentUser ? currentUser.isRegionalReviewManager : false
  const isTechnicalSupport = currentUser ? currentUser.isTechnicalSupport : false
  const eulaAccepted = currentUser ? currentUser.eulaAccepted : false
  const isSuperAdmin = currentUser ? currentUser.isSuperAdmin : false
  const isUnconfirmed = currentUser ? currentUser.isUnconfirmed : false
  const mustAcceptEula = loggedIn && !eulaAccepted && !isSuperAdmin
  const qaModeEnabled = import.meta.env.VITE_QA_MODE === "true"

  useEffect(() => {
    if (loggedIn && !mustAcceptEula && !isUnconfirmed && afterLoginPath) {
      // Defense in depth for after-login redirects
      if (isSafeAppPath(afterLoginPath)) navigate(afterLoginPath)
      setAfterLoginPath(null)
    }
  }, [loggedIn, mustAcceptEula, isUnconfirmed, afterLoginPath])

  useEffect(() => {
    if (tokenExpired) {
      resetAuth()
      setAfterLoginPath(location.pathname)
      navigate("/login")
      uiStore.flashMessage.show(EFlashMessageStatus.warning, null, t("auth.tokenExpired"), 3000)
    }
  }, [tokenExpired])

  useSyncPathWithStore()

  const superAdminOnlyRoutes = (
    <>
      <Route path="/jurisdictions/new" element={<NewJurisdictionScreen />} />
      <Route path={jurisdictionPaths.adminEdit} element={<JurisdictionInfoRoute mode="edit" />} />
      <Route path="/requirements-library" element={<RequirementsLibraryScreen />} />
      <Route path="/question-bank" element={<QuestionBankScreen />} />
      <Route path="/requirement-templates" element={<RequirementTemplatesScreen />} />
      <Route path="/requirement-templates/new" element={<NewRequirementTemplateScreen />} />
      <Route path="/requirement-templates/:requirementTemplateId/edit" element={<EditRequirementTemplateScreen />} />
      <Route path="/template-versions" element={<RedirectScreen path="/requirement-templates" />} />
      <Route path="/template-versions/:templateVersionId" element={<TemplateVersionScreen />} />
      <Route path="/configuration-management" element={<SiteConfigurationManagementScreen />} />
      <Route path="/configuration-management/sitewide-message" element={<SitewideMessageScreen />} />
      <Route path="/configuration-management/help-drawer-setup" element={<HelpDrawerSetupScreen />} />
      <Route path="/configuration-management/help-videos" element={<HelpVideosManagementScreen />} />
      <Route path="/configuration-management/info-documents" element={<InfoDocumentsManagementScreen />} />
      <Route path="/configuration-management/template-categories" element={<TemplateCategoriesScreen />} />
      <Route path="/configuration-management/revision-reason-setup" element={<RevisionReasonSetupScreen />} />
      {/* DEPRECATED: /configuration-management/standardization-setup route removed.
          Super admins toggle publicly_previewable directly on TemplateVersionScreen. */}
      <Route path="/configuration-management/users" element={<AdminUserIndexScreen />} />
      <Route path="/configuration-management/global-feature-access" element={<AdminGlobalFeatureAccessScreen />} />
      <Route path="/configuration-management/release-notes" element={<ReleaseNotesManagementScreen />} />
      <Route path="/configuration-management/release-notes/new" element={<ReleaseNoteFormScreen />} />
      <Route path="/configuration-management/release-notes/:releaseNoteId" element={<ReleaseNoteFormScreen />} />
      <Route
        path="/configuration-management/global-feature-access/submission-inbox"
        element={<AdminSubmissionInboxScreen />}
      />
      <Route
        path="/configuration-management/global-feature-access/access-control-for-revision-requests-to-submitters"
        element={<AdminDesignatedReviewerScreen />}
      />
      <Route
        path="/configuration-management/global-feature-access/code-compliance"
        element={<CodeComplianceSetupScreen />}
      />
      <Route
        path="/configuration-management/global-feature-access/project-meetings"
        element={<ProjectMeetingsFeatureAccessScreen />}
      />
      <Route
        path="/configuration-management/global-feature-access/overheating-tool"
        element={<OverheatingToolFeatureAccessScreen />}
      />
      {qaModeEnabled && (
        <Route
          path="/configuration-management/global-feature-access/qa-tools"
          element={<QaToolsFeatureAccessScreen />}
        />
      )}
      <Route path="/configuration-management/users/invite" element={<AdminInviteScreen />} />
      <Route path="/reporting" element={<ReportingScreen />} />
      <Route path="/reporting/export-template-summary" element={<ExportTemplateSummaryScreen />} />
      <Route path="/reporting/step-code-data" element={<StepCodeDataScreen />} />
      <Route path="/reporting/:reportKey" element={<ReportScreen />} />
    </>
  )

  const energyStepRoutes = (prefix: string) => (
    <>
      <Route path={`${prefix}/energy-step`} element={<EnergyStepRequirementsScreen />} />
      <Route path={`${prefix}/energy-step/part-9`} element={<Part9StepCodeConfigScreen />} />
      <Route path={`${prefix}/energy-step/part-3`} element={<Part3OccupancyOverviewScreen />} />
      <Route path={`${prefix}/energy-step/part-3/:occupancyKey`} element={<Part3OccupancyDetailScreen />} />
      <Route path={`${prefix}/energy-step/climate-zones`} element={<ClimateZonesScreen />} />
    </>
  )

  const apiSettingsRoutes = (path: string) => (
    <Route path={path} element={<ExternalApiKeysIndexScreen />}>
      <Route path="create" element={<ExternalApiKeyModalSubRoute />} />
      <Route path=":externalApiKeyId/manage" element={<ExternalApiKeyModalSubRoute />} />
    </Route>
  )

  const adminOrManagerRoutes = (
    <>
      <Route path="/configuration/users" element={<JurisdictionUserIndexScreen />} />
      <Route path="/configuration/users/invite" element={<InviteScreen />} />
      {apiSettingsRoutes("/configuration/api-settings")}
      {energyStepRoutes("/configuration")}
      <Route element={<LegacyStaffRoute />}>
        <Route path="/jurisdictions/:jurisdictionId/users" element={<JurisdictionUserIndexScreen />} />
        <Route path="/jurisdictions/:jurisdictionId/users/invite" element={<InviteScreen />} />
        {apiSettingsRoutes("/jurisdictions/:jurisdictionId/api-settings")}
        {energyStepRoutes("/jurisdictions/:jurisdictionId/configuration-management")}
      </Route>
      <Route path="/jurisdictions/:jurisdictionId/update" element={<EditJurisdictionScreen />} />
      <Route path="/jurisdictions/:jurisdictionId/export-templates" element={<ExportTemplatesScreen />} />
    </>
  )

  const technicalSupportOrManagerRoutes = (
    <>
      <Route path={jurisdictionPaths.configuration} element={<ConfigurationManagementScreen />} />
      <Route path={jurisdictionPaths.edit} element={<JurisdictionInfoRoute mode="edit" active />} />
      <Route path={jurisdictionPaths.legacyConfiguration} element={<LegacyJurisdictionRedirect configuration />} />
      {projectMeetingsEnabled && (
        <>
          <Route
            path="/configuration/feature-access/project-meetings"
            element={<ProjectMeetingsJurisdictionFeatureAccessScreen />}
          />
          <Route element={<LegacyStaffRoute />}>
            <Route
              path="/jurisdictions/:jurisdictionId/configuration-management/feature-access/project-meetings"
              element={<ProjectMeetingsJurisdictionFeatureAccessScreen />}
            />
          </Route>
        </>
      )}
    </>
  )

  const managerOrReviewerRoutes = (
    <>
      <Route path="/submission-inbox/projects/:permitProjectId">
        <Route index element={<InboxProjectDetailScreen />} />
        <Route path="*" element={<InboxProjectDetailScreen />} />
      </Route>
      <Route path="/submission-inbox" element={<ReviewerWorkspaceScreen />} />
      <Route path="/meetings/:meetingId" element={<ReviewerWorkspaceScreen />} />
      <Route path="/meetings" element={<ReviewerWorkspaceScreen />} />
      {allowDesignatedReviewer && (
        <Route
          path="/configuration/feature-access/limit-who-can-request-revisions-from-submitters"
          element={<DesignatedReviewerScreen />}
        />
      )}
      {energyStepRoutes("/configuration")}
      <Route element={<LegacyStaffRoute />}>
        <Route path="/jurisdictions/:jurisdictionId/submission-inbox/projects/:permitProjectId">
          <Route index element={<InboxProjectDetailScreen />} />
          <Route path="*" element={<InboxProjectDetailScreen />} />
        </Route>
        <Route path="/jurisdictions/:jurisdictionId/submission-inbox" element={<ReviewerWorkspaceScreen />} />
        <Route path="/jurisdictions/:jurisdictionId/meetings/:meetingId" element={<ReviewerWorkspaceScreen />} />
        <Route path="/jurisdictions/:jurisdictionId/meetings" element={<ReviewerWorkspaceScreen />} />
        {allowDesignatedReviewer && (
          <Route
            path="/jurisdictions/:jurisdictionId/configuration-management/feature-access/limit-who-can-request-revisions-from-submitters"
            element={<DesignatedReviewerScreen />}
          />
        )}
        {energyStepRoutes("/jurisdictions/:jurisdictionId/configuration-management")}
      </Route>
      <Route path="/permit-applications/:permitApplicationId" element={<ReviewPermitApplicationScreen />} />
    </>
  )

  const reviewManagerOnlyRoutes = (
    <>
      <Route
        path="/digital-building-permits/:templateVersionId/edit"
        element={<JurisdictionEditDigitalPermitScreen />}
      />
      <Route
        path="/digital-building-permits/:templateVersionId/application-info/edit"
        element={<JurisdictionPermitApplicationInfoEditScreen />}
      />
      <Route
        path="/digital-building-permits/:templateVersionId/settings"
        element={<JurisdictionDigitalPermitSettingsScreen />}
      />
      <Route path="/configuration/feature-access" element={<ReviewManagerFeatureAccessScreen />} />
      <Route
        path="/configuration/feature-access/my-jurisdiction-about-page"
        element={<ReviewStaffMyJurisdictionAboutPageScreen />}
      />
      <Route
        path="/configuration/feature-access/submissions-inbox-setup"
        element={<SubmissionsInboxSetupScreenLazy />}
      />
      <Route path="/configuration/resources" element={<ResourcesScreenLazy />} />
      <Route element={<LegacyStaffRoute />}>
        <Route
          path="/jurisdictions/:jurisdictionId/configuration-management/feature-access"
          element={<ReviewManagerFeatureAccessScreen />}
        />
        <Route
          path="/jurisdictions/:jurisdictionId/configuration-management/feature-access/my-jurisdiction-about-page"
          element={<ReviewStaffMyJurisdictionAboutPageScreen />}
        />
        <Route
          path="/jurisdictions/:jurisdictionId/configuration-management/feature-access/submissions-inbox-setup"
          element={<SubmissionsInboxSetupScreenLazy />}
        />
        <Route
          path="/jurisdictions/:jurisdictionId/configuration-management/resources"
          element={<ResourcesScreenLazy />}
        />
        <Route
          path="/jurisdictions/:jurisdictionId/api-settings/api-mappings/digital-building-permits/:templateVersionId/edit"
          element={<EditJurisdictionApiMappingScreen />}
        />
      </Route>
      <Route path="/digital-building-permits" element={<JurisdictionDigitalPermitScreen />} />
      <Route path="/api-settings/api-mappings" element={<JurisdictionApiMappingsSetupIndexScreen />} />
      <Route
        path="/api-settings/api-mappings/digital-building-permits/:templateVersionId/edit"
        element={<EditJurisdictionApiMappingScreen />}
      />
    </>
  )

  // Step 4: Calculate isAllowed props using safe booleans
  const isAllowedForAdminOrManager =
    loggedIn && !mustAcceptEula && (isReviewManager || isRegionalReviewManager || isSuperAdmin || isTechnicalSupport)

  const isAllowedForManagerOrReviewer = loggedIn && !mustAcceptEula && isReviewStaff
  const isAllowedForReviewManagerOnly = loggedIn && !mustAcceptEula && (isReviewManager || isRegionalReviewManager)
  const isAllowedForTechnicalSupportOrManager =
    loggedIn && !mustAcceptEula && (isTechnicalSupport || isAllowedForReviewManagerOnly)

  return (
    <>
      <ObservedRoutes location={background || location}>
        {mustAcceptEula && (
          // Onboarding step 1: EULA
          <Route path="/" element={<EULAScreen />} />
        )}
        {loggedIn && eulaAccepted && isUnconfirmed && (
          // Onboarding step 2: confirm email - only profile screens available
          <>
            <Route path="/" element={<ProfileScreen />} />
            <Route path="/profile" element={<ProfileScreen />} />
            <Route path="/profile/eula" element={<EULAScreen withClose />} />
            <Route path="*" element={<RedirectScreen path="/" />} />
          </>
        )}
        {loggedIn && !isUnconfirmed && <Route path="/" element={<HomeScreen />} />}
        {!loggedIn && <Route path="/" element={<RedirectScreen path="/about" />} />}
        <Route
          element={
            <ProtectedRoute
              isAllowed={loggedIn && !mustAcceptEula && !isUnconfirmed}
              redirectPath={mustAcceptEula && "/"}
            />
          }
        >
          {/* Migrate old permit-projects paths to new structure */}
          <Route path="/permit-projects" element={<RedirectScreen path="/projects" />} />
          <Route path="/permit-projects/projects">
            <Route index element={<RedirectScreen path="/projects" />} />
            <Route path="*" element={<RedirectScreen path="/projects" />} />
          </Route>
          <Route path="/permit-projects/step-codes">
            <Route index element={<RedirectScreen path="/step-codes" />} />
            <Route path="*" element={<RedirectScreen path="/step-codes" />} />
          </Route>
          {/* Disabled: New Permit Application screen */}
          <Route path="/permit-applications/:permitApplicationId/edit" element={<EditPermitApplicationScreen />} />
          <Route
            element={<ProtectedRoute isAllowed={loggedIn && !mustAcceptEula} redirectPath={mustAcceptEula && "/"} />}
          >
            <Route path="/step-codes">
              <Route index element={<ProjectDashboardScreen />} />
              <Route path="*" element={<ProjectDashboardScreen />} />
            </Route>
            <Route path="/pre-checks" element={<ProjectDashboardScreen />} />
            <Route path="/pre-checks/new" element={<PreCheckForm />} />
            <Route path="/pre-checks/new/:section" element={<PreCheckForm />} />
            <Route path="/pre-checks/:preCheckId/edit/" element={<PreCheckForm />} />
            <Route path="/pre-checks/:preCheckId/edit/:section" element={<PreCheckForm />} />
            <Route path="/pre-checks/:preCheckId/viewer" element={<PreCheckViewer />} />
            {overheatingToolEnabled ? (
              <>
                <Route path="/overheating-codes" element={<ProjectDashboardScreen />} />
                <Route path="/overheating-codes/new" element={<OverheatingCodeForm />} />
                <Route path="/overheating-codes/new/:section" element={<OverheatingCodeForm />} />
                <Route path="/overheating-codes/:overheatingCodeId/edit/" element={<OverheatingCodeForm />} />
                <Route path="/overheating-codes/:overheatingCodeId/edit/:section" element={<OverheatingCodeForm />} />
              </>
            ) : (
              <Route path="/overheating-codes">
                <Route index element={<OverheatingCodeUnavailableScreen />} />
                <Route path="*" element={<OverheatingCodeUnavailableScreen />} />
              </Route>
            )}
            <Route path="/documents" element={<ProjectDashboardScreen />} />
            {/* Already handled above with path-based tabs */}
            <Route path="/projects" element={<ProjectDashboardScreen />} />
            {/* REVIEW STAFF PROJECT MEMBER TODO: this screen renders for any confirmed
                signed-in user. The API limits show, accept, and decline to submitters.
                Accept does not check sandbox. If review staff can be members, the
                project show view must stay the inbox view, and accept must check
                sandbox so they are not sent to an overview they cannot open. */}
            <Route path="/project-invitations/:invitationToken" element={<AcceptProjectInvitationScreen />} />
            <Route path="/projects/new" element={<NewPermitProjectScreen />} />
            <Route path="/projects/:permitProjectId">
              <Route index element={<PermitProjectScreen />} />
              <Route path="*" element={<PermitProjectScreen />} />
            </Route>
            <Route path="/projects/:permitProjectId/add-permits" element={<AddPermitApplicationToProjectScreen />} />
            <Route element={<ProtectedRoute isAllowed={projectMeetingsEnabled} redirectPath="/not-found" />}>
              <Route path="/projects/:permitProjectId/meetings/new" element={<ProjectMeetingRequestScreen />} />
              <Route
                path="/projects/:permitProjectId/meetings/:projectMeetingId/edit/:section"
                element={<ProjectMeetingScreen />}
              />
              <Route
                path="/projects/:permitProjectId/meetings/:projectMeetingId/sent"
                element={<ProjectMeetingSentScreen />}
              />
            </Route>
            {/* Disabled: New Permit Application screen */}
            <Route path="/permit-applications/:permitApplicationId/edit" element={<EditPermitApplicationScreen />} />
            <Route
              path="/permit-applications/:permitApplicationId/edit/part-9-step-code"
              element={<Part9StepCodeForm />}
            />
            <Route
              path="/permit-applications/:permitApplicationId/edit/part-9-step-code/:section"
              element={<Part9StepCodeForm />}
            />
            <Route
              path="/permit-applications/:permitApplicationId/edit/part-9-step-code/stages/:stage/:section"
              element={<Part9StepCodeForm />}
            />
            <Route path="/part-9-step-code/new/:section" element={<Part9StepCodeForm />} />
            <Route path="/part-9-step-code/:stepCodeId" element={<Part9StepCodeForm />} />
            <Route path="/part-9-step-code/:stepCodeId/:section" element={<Part9StepCodeForm />} />
            <Route
              path="/permit-applications/:permitApplicationId/edit/part-3-step-code"
              element={<Part3StepCodeForm />}
            />
            <Route
              path="/permit-applications/:permitApplicationId/edit/part-3-step-code/:section"
              element={<Part3StepCodeForm />}
            />
            <Route
              path="/permit-applications/:permitApplicationId/edit/part-3-step-code/stages/:stage/:section"
              element={<Part3StepCodeForm />}
            />
            <Route
              path="/permit-applications/:permitApplicationId/sucessful-submission"
              element={<SuccessfulSubmissionScreen />}
            />
            <Route
              path="/project-readiness-tools/create-a-step-codes-compliance-report/building-categories"
              element={<SelectStepCodeRequirementsScreen />}
            />
          </Route>
        </Route>

        <Route element={<ProtectedRoute isAllowed={loggedIn && !isUnconfirmed} />}>
          <Route path="/profile" element={<ProfileScreen />} />
        </Route>

        <Route element={<ProtectedRoute isAllowed={loggedIn} />}>
          <Route path="/project-readiness-tools/check-digital-seals" element={<CheckDigitalSealsScreen />} />
        </Route>

        <Route element={<ProtectedRoute isAllowed={loggedIn && !currentUser?.isSuperAdmin && !isUnconfirmed} />}>
          <Route path="/profile/eula" element={<EULAScreen withClose />} />
        </Route>

        <Route
          element={
            <ProtectedRoute
              isAllowed={isAllowedForAdminOrManager && !isUnconfirmed}
              redirectPath={(mustAcceptEula && "/") || (loggedIn && "/not-found")}
            />
          }
        >
          <Route element={<ConfigurationTarget />}>{adminOrManagerRoutes}</Route>
        </Route>

        <Route
          element={
            <ProtectedRoute
              isAllowed={loggedIn && isSuperAdmin && !isUnconfirmed}
              redirectPath={loggedIn && "/not-found"}
            />
          }
        >
          {superAdminOnlyRoutes}
        </Route>

        <Route
          element={
            <ProtectedRoute
              isAllowed={isAllowedForManagerOrReviewer && !isUnconfirmed}
              redirectPath={(mustAcceptEula && "/") || (loggedIn && "/not-found")}
            />
          }
        >
          <Route element={<ConfigurationTarget />}>{managerOrReviewerRoutes}</Route>
        </Route>

        <Route
          element={
            <ProtectedRoute
              isAllowed={isAllowedForTechnicalSupportOrManager && !isUnconfirmed}
              redirectPath={(mustAcceptEula && "/") || (loggedIn && "/not-found")}
            />
          }
        >
          <Route element={<ConfigurationTarget />}>{technicalSupportOrManagerRoutes}</Route>
        </Route>

        <Route
          element={
            <ProtectedRoute
              isAllowed={isAllowedForReviewManagerOnly && !isUnconfirmed}
              redirectPath={(mustAcceptEula && "/") || (loggedIn && "/not-found")}
            />
          }
        >
          <Route element={<ConfigurationTarget />}>{reviewManagerOnlyRoutes}</Route>
        </Route>

        <Route
          element={
            <ProtectedRoute
              isAllowed={(isAllowedForManagerOrReviewer || isAllowedForAdminOrManager) && !isUnconfirmed}
              redirectPath={(mustAcceptEula && "/") || (loggedIn && "/not-found")}
            />
          }
        >
          <Route path={jurisdictionPaths.preview} element={<JurisdictionInfoRoute mode="preview" />} />
        </Route>

        <Route element={<ProtectedRoute isAllowed={!loggedIn} redirectPath="/" />}>
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/admin" element={<LoginScreen isAdmin />} />
        </Route>
        {/* Public Routes */}
        <Route path="/accept-invitation" element={<AcceptInvitationScreen />} />
        <Route path="/contact" element={<ContactScreen />} />
        <Route path="/release-notes" element={<ReleaseNotesScreen />} />
        <Route path="/videos" element={<HelpVideosIndexScreen />} />
        <Route path="/videos/:videoId" element={<HelpVideoScreen />} />
        <Route path="/info-documents" element={<InfoDocumentsIndexScreen />} />
        <Route path="/standardization-preview" element={<StandardizationPreviewScreen />} />
        <Route path="/permit-application-info/:requirementTemplateId" element={<PermitApplicationInfoScreen />} />
        <Route path="/template-versions/:templateVersionId/preview" element={<TemplateVersionPreviewScreen />} />
        <Route path="/project-readiness-tools" element={<ProjectReadinessToolsIndexScreen />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyScreen />} />
        <Route path="/compare-access-levels" element={<CompareAccessLevelsScreen />} />
        <Route
          path="/project-readiness-tools/create-your-letters-of-assurance"
          element={<LettersOfAssuranceScreen />}
        />
        <Route
          path="/project-readiness-tools/create-a-step-codes-compliance-report"
          element={<CheckStepCodeRequirementsScreen />}
        />
        <Route
          path="/project-readiness-tools/look-up-step-codes-requirements"
          element={<LookUpStepCodesRequirementsForYourProjectScreen />}
        />
        <Route path="/project-readiness-tools/pre-check" element={<PreCheckInfoScreen />} />
        <Route
          path="/onboarding-checklist-page-for-lg-adopting"
          element={<OnboardingChecklistPageForLgAdoptingScreen />}
        />
        <Route path="/confirmed" element={<EmailConfirmedScreen />} />
        <Route path="/about" element={<LandingScreen />} />
        <Route
          path="/jurisdictions"
          element={
            loggedIn && isUnconfirmed ? (
              <RedirectScreen path="/" />
            ) : currentUser?.isSuperAdmin ? (
              <JurisdictionIndexScreen />
            ) : (
              <LimitedJurisdictionIndexScreen />
            )
          }
        />
        <Route
          path="/jurisdictions/:jurisdictionId/step-code-requirements"
          element={<JurisdictionStepCodeRequirementsScreen />}
        />
        <Route
          path="/jurisdictions/:jurisdictionId"
          element={loggedIn && isUnconfirmed ? <RedirectScreen path="/" /> : <LegacyJurisdictionRedirect />}
        />
        <Route
          path={jurisdictionPaths.about}
          element={loggedIn && isUnconfirmed ? <RedirectScreen path="/" /> : <JurisdictionInfoRoute mode="public" />}
        />
        <Route path="/part-3-step-code" element={<RedirectScreen path="start" />} />
        <Route path="/part-3-step-code/:stepCodeId" element={<Part3StepCodeForm />} />
        <Route path="/part-3-step-code/:stepCodeId/stages/:stage/:section" element={<Part3StepCodeForm />} />
        <Route path="/part-3-step-code/:stepCodeId/:section" element={<Part3StepCodeForm />} />
        <Route path="/part-3-step-code/:section" element={<Part3StepCodeForm />} />
        <Route path="/part-9-step-code/new" element={<RedirectScreen path="/part-9-step-code/new/start" />} />
        <Route path="/part-9-step-code/:stepCodeId/stages/:stage/:section" element={<Part9StepCodeForm />} />
        <Route path="/part-9-step-code/:section" element={<Part9StepCodeForm />} />
        <Route path="*" element={<NotFoundScreen />} />
      </ObservedRoutes>
    </>
  )
})
