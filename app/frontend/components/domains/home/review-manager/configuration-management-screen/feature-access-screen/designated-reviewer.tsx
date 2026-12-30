import { observer } from "mobx-react-lite"
import React from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { useJurisdiction } from "../../../../../../hooks/resources/use-jurisdiction"
import { ErrorScreen } from "../../../../../shared/base/error-screen"
import { LoadingScreen } from "../../../../../shared/base/loading-screen"
import { DesignatedReviewerSettings } from "../../../../../shared/designated-reviewer-settings"

export const DesignatedReviewerScreen = observer(() => {
  const i18nPrefix = "home.configurationManagement.featureAccess"
  const { currentJurisdiction, error } = useJurisdiction()
  const navigate = useNavigate()
  const { t } = useTranslation()
  if (error) return <ErrorScreen error={error} />
  if (!currentJurisdiction) return <LoadingScreen />

  return (
    <DesignatedReviewerSettings
      handleBack={() => navigate(-1)}
      title={t(`${i18nPrefix}.designatedReviewer`)}
      isEnabled={currentJurisdiction.allowDesignatedReviewer}
      onToggle={(checked) => currentJurisdiction.update({ allowDesignatedReviewer: checked })}
    />
  )
})
