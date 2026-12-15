import { Button, Container, Text, VStack } from "@chakra-ui/react"
import { observer } from "mobx-react-lite"
import React, { lazy } from "react"
import { useTranslation } from "react-i18next"
import { generatePath, Navigate, Outlet, useLocation, useParams } from "react-router-dom"
import { useJurisdiction } from "../../../hooks/resources/use-jurisdiction"
import { useMst } from "../../../setup/root"
import { ErrorScreen } from "../../shared/base/error-screen"
import { LoadingScreen } from "../../shared/base/loading-screen"
import { RouterLinkButton } from "../../shared/navigation/router-link-button"
import { Can } from "../../shared/user/can"
import {
  canPreviewJurisdiction,
  configurationAccess,
  jurisdictionPaths,
  legacyDestination,
  staffDestination,
} from "./jurisdiction-paths"

const JurisdictionScreen = lazy(() =>
  import("../jurisdictions/jurisdiction-screen").then((module) => ({ default: module.JurisdictionScreen }))
)

export function LegacyJurisdictionRedirect({ configuration = false }) {
  const { jurisdictionId } = useParams()
  const location = useLocation()
  return <Navigate replace to={legacyDestination(configuration, jurisdictionId, location)} />
}

// Old jurisdiction URLs keep working. A matching membership moves to the task URL.
// Super admins stay on the named jurisdiction because they have no selected membership.
export const LegacyStaffRoute = observer(() => {
  const location = useLocation()
  const {
    userStore: { currentUser },
  } = useMst()
  const pathname = staffDestination(location.pathname)
  if (!currentUser) return <LoadingScreen />
  if (pathname && configurationAccess(location.pathname, currentUser) === "active") {
    return <Navigate replace to={{ pathname, search: location.search, hash: location.hash }} />
  }
  return <Outlet />
})

// Resolve targeted links before mounting a child that might load or change the wrong jurisdiction.
export const ConfigurationTarget = observer(() => {
  const { userStore, uiStore, sandboxStore } = useMst()
  const { currentUser } = userStore
  const { pathname } = useLocation()
  const { t } = useTranslation()
  const access = configurationAccess(pathname, currentUser)
  if (access === "unscoped") return <Outlet />
  if (access === "missing") return <ErrorScreen error={new Error(t("jurisdiction.missingMembership"))} />
  if (access === "denied") return <Navigate replace to="/not-found" />
  if (access === "active") return <Outlet key={currentUser.jurisdiction.id} />

  const name = access.qualifiedName
  return (
    <VStack as="main" py={10} spacing={4}>
      <Text>{t("jurisdiction.switchForLink", { name })}</Text>
      {sandboxStore.isSandboxActive ? (
        <Text>{t("sandbox.disableJurisdictionSwitchTooltip")}</Text>
      ) : (
        <Button variant="primary" onClick={() => uiStore.setCurrentlySelectedJurisdictionId(access.id)}>
          {t("jurisdiction.switchTo", { name })}
        </Button>
      )}
      <RouterLinkButton variant="link" to="/">
        {t("ui.backHome")}
      </RouterLinkButton>
    </VStack>
  )
})

export const JurisdictionInfoRoute = observer(
  ({ mode, active = false }: { mode: "public" | "preview" | "edit"; active?: boolean }) => {
    const { currentJurisdiction, error } = useJurisdiction(active ? "active" : "info")
    const { userStore, uiStore } = useMst()
    const { currentUser } = userStore
    const { t } = useTranslation()
    if (error) return <ErrorScreen error={error} />
    if (!currentJurisdiction) return <LoadingScreen />

    const canPreview = canPreviewJurisdiction(currentUser, currentJurisdiction.id)
    if (mode === "preview" && !canPreview) return <Navigate replace to="/not-found" />

    const content = (
      <>
        {canPreview && mode !== "preview" && (
          <Container maxW="container.lg" py={3} textAlign="right">
            <RouterLinkButton
              variant="secondary"
              to={generatePath(jurisdictionPaths.preview, {
                jurisdictionId: currentJurisdiction.slug || currentJurisdiction.id,
              })}
              target={mode === "edit" ? "_blank" : undefined}
              rel="noopener noreferrer"
            >
              {t("jurisdiction.previewSavedAboutPage")}
            </RouterLinkButton>
          </Container>
        )}
        <JurisdictionScreen
          key={`${mode}:${currentJurisdiction.id}`}
          mode={mode}
          currentJurisdiction={currentJurisdiction}
          onDirtyChange={active ? uiStore.setJurisdictionInfoDirty : undefined}
        />
      </>
    )
    if (mode !== "edit") return content
    return (
      <Can
        action="jurisdiction:manage"
        data={{ jurisdiction: currentJurisdiction }}
        onPermissionDeniedRender={<Navigate replace to="/not-found" />}
      >
        {content}
      </Can>
    )
  }
)
