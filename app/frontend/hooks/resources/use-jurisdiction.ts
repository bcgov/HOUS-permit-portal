import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useLocation, useParams } from "react-router-dom"
import { activeStaffPath } from "../../components/domains/navigation/jurisdiction-paths"
import { IJurisdiction } from "../../models/jurisdiction"
import { useMst } from "../../setup/root"

export const useJurisdiction = (
  source: "url" | "info" | "active" = "url"
): { currentJurisdiction: IJurisdiction | null; error: Error | undefined } => {
  const params = useParams()
  const { pathname } = useLocation()
  const { jurisdictionStore, userStore } = useMst()
  const { currentUser } = userStore
  const active = currentUser?.jurisdiction
  const useActive = source === "active" || (source === "url" && activeStaffPath(pathname))
  const jurisdictionId = useActive ? active?.id : params.jurisdictionId
  const [loaded, setLoaded] = useState<string>()
  const [error, setError] = useState<Error>()
  const { t } = useTranslation()

  useEffect(() => {
    if (!jurisdictionId) return
    const controller = new AbortController()
    const { signal } = controller
    setError(undefined)
    const fail = () => {
      if (!signal.aborted) setError(new Error(t("errors.fetchJurisdiction")))
    }
    jurisdictionStore
      .fetchJurisdiction(jurisdictionId, { refresh: source === "info" || useActive, signal })
      .then((record) => {
        if (signal.aborted) return
        if (!record || (record.id !== jurisdictionId && record.slug !== jurisdictionId)) return fail()
        jurisdictionStore.setCurrentJurisdiction(record.id)
        setLoaded(jurisdictionId)
      }, fail)
    return () => controller.abort()
  }, [jurisdictionId, pathname, source])

  // A membership from session validation may only contain a partial record.
  const record = useActive ? active : jurisdictionStore.currentJurisdiction
  const matches = record && (record.id === jurisdictionId || record.slug === jurisdictionId)
  const ready = matches && (!useActive && source === "url" ? true : loaded === jurisdictionId)
  return { currentJurisdiction: ready ? record : null, error }
}
