import { Button, Container, Flex, Heading, Text, VStack } from "@chakra-ui/react"
import { CaretLeft } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React, { Suspense } from "react"
import { Trans, useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { useJurisdiction } from "../../../../../../hooks/resources/use-jurisdiction"
import { useMst } from "../../../../../../setup/root"
import { ESubmissionContactClass } from "../../../../../../types/enums"
import { ErrorScreen } from "../../../../../shared/base/error-screen"
import { LoadingScreen } from "../../../../../shared/base/loading-screen"
import { SwitchButton } from "../../../../../shared/buttons/switch-button"
import { SubNavBar } from "../../../../navigation/sub-nav-bar"
import { SubmissionContactForm } from "../shared/submission-contact-form"

export const SubmissionsInboxSetupScreen: React.FC = observer(function SubmissionsInboxSetupScreen() {
  const i18nPrefix = "home.configurationManagement.featureAccess" // from inbox-feature-access
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { currentJurisdiction, error: jurisdictionError } = useJurisdiction() // from both, aliased error
  const { userStore } = useMst()

  const handleToggle = (checked) => {
    currentJurisdiction?.update({ inboxEnabled: checked })
  }

  if (jurisdictionError) {
    return <ErrorScreen />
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
      href: `/jurisdictions/${slug}/configuration-management/feature-access/submissions-inbox-setup`,
      title: t("site.breadcrumb.submissionsInboxSetup"),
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
      <Container maxW="container.lg" p={8} as={"main"}>
        <VStack alignItems={"flex-start"} w={"full"} h={"full"} gap={6}>
          <Button variant="link" onClick={() => navigate(-1)} leftIcon={<CaretLeft size={20} />} textDecoration="none">
            {t("ui.back")}
          </Button>
          <Flex align="center" w="100%" direction="column" alignItems="flex-start">
            <Heading as="h1" m={0}>
              {t(`${i18nPrefix}.submissionInbox`)}
            </Heading>
            <Text color="text.secondary" fontSize="lg" mt={2}>
              <Trans i18nKey={`${i18nPrefix}.submissionInboxDescription`} />
            </Text>
          </Flex>
        </VStack>
        {/* Content from original SubmissionsInboxSetupScreen's VStack */}
        <VStack spacing={4} align="start" w="full" mt={8}>
          <Heading as="h2" fontSize="lg" m={0}>
            {t(`${i18nPrefix}.emailRecipients`)}
          </Heading>
          <Text color="text.secondary">{t(`${i18nPrefix}.emailRecipientsDescription`)}</Text>
          <Suspense fallback={<LoadingScreen />}>
            {currentJurisdiction && (
              <SubmissionContactForm
                jurisdiction={currentJurisdiction}
                contactClass={ESubmissionContactClass.application}
              />
            )}
          </Suspense>
        </VStack>
        {/* Content from InboxFeatureAccessScreen for the toggle */}
        <Flex mt={8} align="center" w="100%" direction="column" alignItems="flex-start">
          <Heading as="h2" fontSize="2xl" fontWeight="bold" m={0} mb={2}>
            {t(`${i18nPrefix}.acceptPermitApplications`)}
          </Heading>
          <Text color="text.secondary" fontSize="lg" mb={2} mt={2}>
            {t(`${i18nPrefix}.switchButtonInstructions`)}
          </Text>
          <SwitchButton
            isChecked={currentJurisdiction?.inboxEnabled ?? false}
            onChange={(e) => handleToggle(e.target.checked)}
            size={"lg"}
          />
        </Flex>
      </Container>
    </>
  )
})
