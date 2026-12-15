import { observer } from "mobx-react-lite"
import React, { useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { useJurisdiction } from "../../../../../../hooks/resources/use-jurisdiction"
import { useMst } from "../../../../../../setup/root"
import { DesignatedReviewerSettings } from "../../../../../shared/designated-reviewer-settings"
import { SubNavBar } from "../../../../navigation/sub-nav-bar"

export const DesignatedReviewerScreen = observer(() => {
  const i18nPrefix = "home.configurationManagement.featureAccess"
  const { currentJurisdiction } = useJurisdiction()
  const { userStore } = useMst()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [isEnabled, setIsEnabled] = useState(currentJurisdiction?.allowDesignatedReviewer ?? false)

  const handleToggle = (checked: boolean) => {
    setIsEnabled(checked)
    currentJurisdiction.update({ allowDesignatedReviewer: checked })
  }

  const slug = currentJurisdiction?.slug
  const pageCrumbs = [
    {
      href: `/jurisdictions/${slug}/configuration-management`,
      title: t("site.breadcrumb.configurationManagement"),
    },
    {
      href: `/jurisdictions/${slug}/configuration-management/feature-access`,
      title: t("site.breadcrumb.featureAccess"),
    },
    {
      href: `/jurisdictions/${slug}/configuration-management/feature-access/limit-who-can-request-revisions-from-submitters`,
      title: t("site.breadcrumb.limitWhoCanRequestRevisionsFromSubmitters"),
    },
  ]
  const breadCrumbs = userStore.currentUser?.isSuperAdmin
    ? [
        { href: "/jurisdictions", title: t("site.breadcrumb.jurisdictions") },
        { href: `/jurisdictions/${slug}`, title: currentJurisdiction?.name ?? "" },
        ...pageCrumbs,
      ]
    : pageCrumbs

  return (
    <>
      <SubNavBar staticBreadCrumbs={breadCrumbs} />
      <DesignatedReviewerSettings
        handleBack={() => navigate(-1)}
        title={t(`${i18nPrefix}.designatedReviewer`)}
        isEnabled={isEnabled}
        onToggle={handleToggle}
      />
    </>
  )
})
