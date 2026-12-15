import { observer } from "mobx-react-lite"
import React from "react"
import { useTranslation } from "react-i18next"
import { useJurisdiction } from "../../../../../../hooks/resources/use-jurisdiction"
import { useMst } from "../../../../../../setup/root"
import { FeatureAccessScreen } from "../../../../../shared/base/feature-access-screen"
import { SubNavBar } from "../../../../navigation/sub-nav-bar"

export const ReviewManagerFeatureAccessScreen = observer(() => {
  const i18nPrefix = "home.configurationManagement.featureAccess"
  const { t } = useTranslation()
  const { currentJurisdiction } = useJurisdiction()
  const { siteConfigurationStore, userStore } = useMst()
  const { allowDesignatedReviewer, projectMeetingsEnabled } = siteConfigurationStore

  const features = [
    {
      label: t(`${i18nPrefix}.submissionInbox`),
      enabled: currentJurisdiction?.inboxEnabled,
      route: "submissions-inbox-setup",
    },
    {
      label: t(`${i18nPrefix}.myJurisdictionAboutPage`),
      enabled: currentJurisdiction?.showAboutPage,
      route: "my-jurisdiction-about-page",
    },
  ]

  if (allowDesignatedReviewer) {
    features.push({
      label: t(`${i18nPrefix}.designatedReviewer`),
      enabled: currentJurisdiction?.allowDesignatedReviewer,
      route: "limit-who-can-request-revisions-from-submitters",
    })
  }

  if (projectMeetingsEnabled) {
    features.push({
      label: t(`${i18nPrefix}.projectMeetings`),
      enabled: currentJurisdiction?.projectMeetingsEnabled,
      route: "project-meetings",
    })
  }

  const slug = currentJurisdiction?.slug
  const configurationCrumb = {
    href: `/jurisdictions/${slug}/configuration-management`,
    title: t("site.breadcrumb.configurationManagement"),
  }
  const pageCrumbs = [
    configurationCrumb,
    {
      href: `/jurisdictions/${slug}/configuration-management/feature-access`,
      title: t("site.breadcrumb.featureAccess"),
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
      <FeatureAccessScreen
        i18nPrefix={i18nPrefix}
        title={t(`${i18nPrefix}.title`)}
        description={t(`${i18nPrefix}.description`)}
        features={features}
      />
    </>
  )
})
