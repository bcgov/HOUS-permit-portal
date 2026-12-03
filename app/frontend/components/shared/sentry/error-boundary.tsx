import { ErrorBoundary } from "@sentry/react"
import React, { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { frontendUpdateCheck } from "../../../services/frontend-update"
import { brand } from "../../../styles/brand"
import { radii } from "../../../styles/theme/foundations/border-radii"
import { colors } from "../../../styles/theme/foundations/colors"

// The app's theme provider is inside this boundary, so the fallback owns its styles.
const fallbackStyles = {
  page: {
    color: colors.text.primary,
    fontFamily: `"${brand.fontFamily}", Arial, sans-serif`,
    lineHeight: 1.5,
    padding: "clamp(1rem, 5vw, 3rem)",
  },
  panel: {
    maxWidth: "42rem",
    margin: "clamp(1rem, 6vh, 4rem) auto 0",
    padding: "clamp(1.25rem, 5vw, 2.5rem)",
    backgroundColor: colors.theme.blueLight,
    border: `1px solid ${colors.border.light}`,
    borderTop: `4px solid ${brand.yellow}`,
    borderRadius: radii.lg,
  },
  heading: {
    margin: 0,
    fontSize: "clamp(1.5rem, 4vw, 2rem)",
    lineHeight: 1.25,
  },
  body: { margin: "0.75rem 0 0" },
  actions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.75rem 1rem", marginTop: "1.5rem" },
  reload: {
    minHeight: "2.75rem",
    padding: "0.5rem 1rem",
    backgroundColor: brand.blue,
    color: colors.greys.white,
    border: `1px solid ${brand.blue}`,
    borderRadius: radii.sm,
    cursor: "pointer",
    font: "inherit",
  },
  support: { color: colors.text.link, textDecoration: "underline" },
} satisfies Record<string, React.CSSProperties>

function AppErrorFallback({ error }: { error: unknown }) {
  const { t } = useTranslation()
  const updateCheck = frontendUpdateCheck(error)
  const [updated, setUpdated] = useState<boolean>()

  useEffect(() => {
    let active = true
    updateCheck?.then((result) => {
      if (active) setUpdated(result)
    })
    return () => {
      active = false
    }
  }, [updateCheck])

  const checking = !!updateCheck && updated === undefined

  return (
    <main style={fallbackStyles.page}>
      <div style={fallbackStyles.panel}>
        <div role="alert">
          <h1 style={fallbackStyles.heading}>
            {t(updated ? "sentry.updateTitle" : checking ? "sentry.loadErrorTitle" : "sentry.errorTitle")}
          </h1>
          {!checking && <p style={fallbackStyles.body}>{t(updated ? "sentry.updateBody" : "sentry.errorBody")}</p>}
        </div>
        <div style={fallbackStyles.actions}>
          <button type="button" style={fallbackStyles.reload} onClick={() => window.location.reload()}>
            {t("sentry.reload")}
          </button>
          {!checking && !updated && (
            <a style={fallbackStyles.support} href={`mailto:${t("site.contactEmail")}`}>
              {t("sentry.support")}
            </a>
          )}
        </div>
      </div>
    </main>
  )
}

export function AppErrorBoundary({ children }: { children: React.ReactNode }) {
  return <ErrorBoundary fallback={AppErrorFallback}>{children}</ErrorBoundary>
}
