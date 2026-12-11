import { Box, Container, Heading, ListItem, Text, UnorderedList } from "@chakra-ui/react"
import React from "react"
import { useTranslation } from "react-i18next"
import { useMst } from "../../../../setup/root"
import { RouterLinkButton } from "../../../shared/navigation/router-link-button"

export const CheckStepCodeRequirementsScreen = () => {
  const { t } = useTranslation()
  const { userStore } = useMst()
  const { currentUser } = userStore

  return (
    <Container maxW="container.lg" py={16}>
      <Box>
        <Heading as="h1">{t("projectReadinessTools.checkStepCodeRequirementsScreen.pageHeading")}</Heading>
        <Text mt={8}>{t("projectReadinessTools.checkStepCodeRequirementsScreen.toolIntro")}</Text>
        <UnorderedList mt={4} spacing={2}>
          <ListItem>{t("projectReadinessTools.checkStepCodeRequirementsScreen.toolPoint1")}</ListItem>
          <ListItem>{t("projectReadinessTools.checkStepCodeRequirementsScreen.toolPoint2")}</ListItem>
        </UnorderedList>
        <Text mt={4}>{t("projectReadinessTools.checkStepCodeRequirementsScreen.reportComparison")}</Text>
        <Text mt={4}>{t("projectReadinessTools.checkStepCodeRequirementsScreen.reportNotADecision")}</Text>
        <RouterLinkButton
          size="lg"
          variant="primary"
          mt={4}
          ml={4}
          to="/project-readiness-tools/create-a-step-codes-compliance-report/building-categories"
        >
          {currentUser ? t("ui.start") : t("projectReadinessTools.checkStepCodeRequirementsScreen.loginButton")}
        </RouterLinkButton>

        <Heading as="h2" size="lg" mt={8}>
          {t("projectReadinessTools.checkStepCodeRequirementsScreen.whoTitle")}
        </Heading>
        <Text mt={4}>{t("projectReadinessTools.checkStepCodeRequirementsScreen.whoDescription")}</Text>
        <UnorderedList mt={4} spacing={2}>
          <ListItem>{t("projectReadinessTools.checkStepCodeRequirementsScreen.whoPoint1")}</ListItem>
          <ListItem>{t("projectReadinessTools.checkStepCodeRequirementsScreen.whoPoint2")}</ListItem>
        </UnorderedList>

        <Heading as="h2" size="lg" mt={8}>
          {t("projectReadinessTools.checkStepCodeRequirementsScreen.whenTitle")}
        </Heading>
        <Text mt={4}>{t("projectReadinessTools.checkStepCodeRequirementsScreen.whenDescription")}</Text>

        <Heading as="h2" size="lg" mt={8}>
          {t("projectReadinessTools.checkStepCodeRequirementsScreen.whatToExpectTitle")}
        </Heading>
        <Text mt={4}>{t("projectReadinessTools.checkStepCodeRequirementsScreen.whatToExpectDescription")}</Text>
        <Text mt={4}>{t("projectReadinessTools.checkStepCodeRequirementsScreen.whatToExpectStages")}</Text>

        <Heading as="h3" size="md" mt={8}>
          {t("projectReadinessTools.checkStepCodeRequirementsScreen.whatsIncludedTitle")}
        </Heading>
        <UnorderedList mt={4} spacing={2}>
          <ListItem>{t("projectReadinessTools.checkStepCodeRequirementsScreen.whatsIncludedPoint1")}</ListItem>
          <ListItem>{t("projectReadinessTools.checkStepCodeRequirementsScreen.whatsIncludedPoint2")}</ListItem>
        </UnorderedList>
        {/* <RouterLink to="#" color="text.link">
          {t("projectReadinessTools.checkStepCodeRequirementsScreen.downloadSampleLink")}
        </RouterLink> */}
      </Box>
    </Container>
  )
}
