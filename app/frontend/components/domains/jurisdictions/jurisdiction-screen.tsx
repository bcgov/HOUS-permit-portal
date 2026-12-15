import {
  Accordion,
  Box,
  Button,
  Center,
  Container,
  Flex,
  Grid,
  GridItem,
  Heading,
  Link,
  ListItem,
  Text,
  UnorderedList,
  VStack,
} from "@chakra-ui/react"

import { ArrowSquareOut, FloppyDisk } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React, { useEffect } from "react"
import type { Control } from "react-hook-form"
import { Controller, FormProvider, useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { IJurisdiction } from "../../../models/jurisdiction"
import { useMst } from "../../../setup/root"
import { EFlashMessageStatus } from "../../../types/enums"
import { IContact, TJurisdictionFieldValues } from "../../../types/types"
import { sanitizeTipTapHtml } from "../../../utils/sanitize-tiptap-content"
import { isTipTapEmpty } from "../../../utils/utility-functions"
import { CustomMessageBox } from "../../shared/base/custom-message-box"
import { HeroBanner } from "../../shared/base/hero-banner"
import { HighlightedLayout } from "../../shared/base/highlighted-layout"
import { SafeTipTapDisplay } from "../../shared/editor/safe-tiptap-display"
import { JurisdictionResourcesGridSection } from "../../shared/jurisdiction/jurisdiction-resources-grid-section"
import { JurisdictionMap } from "../../shared/module-wrappers/jurisdiction-map"
import { RouterLink } from "../../shared/navigation/router-link"
import { RouterLinkButton } from "../../shared/navigation/router-link-button"
import { StepCodeRequirementsTable } from "../../shared/step-code-requirements-table"
import { ContactGrid, ContactGridEditor } from "./contacts/contact-grid"
import { JurisdictionAboutAccordionItem } from "./jurisdiction-about-accordion-item"
import { JurisdictionAboutCtaCards } from "./jurisdiction-about-cta-cards"
import {
  JurisdictionAboutSnippetCards,
  JurisdictionAboutSnippetEditor,
  jurisdictionAboutSnippetHasContent,
} from "./jurisdiction-about-snippet-cards"
import {
  contactInfoBannerHasContent,
  JurisdictionContactInfoBanner,
  JurisdictionContactInfoEditor,
} from "./jurisdiction-contact-info-banner"
import { JurisdictionEditorWithPreview } from "./jurisdiction-editor-with-preview"
import { JurisdictionHeroLgWebsiteRow } from "./jurisdiction-hero-lg-website-row"

export interface Jurisdiction {
  name: string
  contacts: IContact[]
}

function jurisdictionRichTextHasPublicContent(html: string | null | undefined): boolean {
  return !isTipTapEmpty(sanitizeTipTapHtml(html ?? ""))
}

function getDefaultJurisdictionValues(jurisdiction: IJurisdiction): TJurisdictionFieldValues {
  return {
    descriptionHtml: jurisdiction.descriptionHtml ?? "",
    checklistHtml: jurisdiction.checklistHtml ?? "",
    lookOutHtml: jurisdiction.lookOutHtml ?? "",
    contactSummaryHtml: jurisdiction.contactSummaryHtml ?? "",
    contactsAttributes: jurisdiction.contacts.slice(),
    mapPosition: jurisdiction.mapPosition || [0, 0],
    mapZoom: jurisdiction.mapZoom || 13,
    processingTimeHtml: jurisdiction.processingTimeHtml ?? "",
    keyStagesHtml: jurisdiction.keyStagesHtml ?? "",
    officeAddress: jurisdiction.officeAddress ?? "",
    officeHours: jurisdiction.officeHours ?? "",
    officeTelephone: jurisdiction.officeTelephone ?? "",
    officeEmail: jurisdiction.officeEmail ?? "",
    websiteUrl: jurisdiction.websiteUrl ?? "",
    timelineAndDeliverablesHtml: jurisdiction.timelineAndDeliverablesHtml ?? "",
  }
}

interface IJurisdictionScreenProps {
  currentJurisdiction: IJurisdiction
  mode: "public" | "preview" | "edit"
  onDirtyChange?: (dirty: boolean) => void
}

export const JurisdictionScreen = observer(({ currentJurisdiction, mode, onDirtyChange }: IJurisdictionScreenProps) => (
  <Flex as="main" direction="column" w="full" bg="greys.white">
    {mode === "edit" ? (
      <JurisdictionEditor currentJurisdiction={currentJurisdiction} onDirtyChange={onDirtyChange} />
    ) : (
      <JurisdictionScreenBody
        currentJurisdiction={currentJurisdiction}
        showAboutPage={mode === "preview" || currentJurisdiction.showAboutPage}
      />
    )}
  </Flex>
))

const JurisdictionEditor = observer(
  ({ currentJurisdiction, onDirtyChange }: Omit<IJurisdictionScreenProps, "mode">) => {
    const { t } = useTranslation()
    const { userStore } = useMst()
    const formMethods = useForm<TJurisdictionFieldValues>({
      mode: "all",
      defaultValues: getDefaultJurisdictionValues(currentJurisdiction),
    })
    const {
      control,
      handleSubmit,
      reset,
      formState: { isDirty, isSubmitting },
    } = formMethods
    const dirty = isDirty || isSubmitting

    useEffect(() => {
      onDirtyChange?.(dirty)
    }, [dirty, onDirtyChange])

    useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

    const onSubmit = async (formData: TJurisdictionFieldValues) => {
      if (await currentJurisdiction.update(formData)) {
        reset(getDefaultJurisdictionValues(currentJurisdiction))
      }
    }

    return (
      <FormProvider {...formMethods}>
        <form onSubmit={handleSubmit(onSubmit)}>
          <JurisdictionScreenBody
            currentJurisdiction={currentJurisdiction}
            showAboutPage
            control={control}
            configureResourcesPath={userStore.currentUser?.isManager ? "/configuration/resources" : undefined}
          />
          <Center w="full" position="fixed" bottom={0} left={0} right={0}>
            <Button
              size="lg"
              mb={4}
              variant="primary"
              type="submit"
              isDisabled={isSubmitting}
              isLoading={isSubmitting}
              loadingText={t("ui.loading")}
              leftIcon={<FloppyDisk size={24} />}
            >
              {t("ui.save")}
            </Button>
          </Center>
        </form>
      </FormProvider>
    )
  }
)

interface IJurisdictionScreenBodyProps {
  currentJurisdiction: IJurisdiction
  showAboutPage: boolean
  control?: Control<TJurisdictionFieldValues>
  configureResourcesPath?: string
}

const JurisdictionScreenBody = observer(
  ({ currentJurisdiction, showAboutPage, control, configureResourcesPath }: IJurisdictionScreenBodyProps) => {
    const { t } = useTranslation()
    const isEditor = !!control
    const richTextProps = { control, jurisdiction: currentJurisdiction }
    const { qualifiedName, inboxEnabled } = currentJurisdiction

    const contactEmail = t("site.contactEmail")
    const emailBody = t("jurisdiction.notUsingBPH.wantToUse.emailBody", {
      jurisdictionName: qualifiedName,
    })
    const mailtoHref = `mailto:${contactEmail}?subject=${t("jurisdiction.notUsingBPH.wantToUse.emailSubject", {
      jurisdictionName: qualifiedName,
    })}&body=${encodeURIComponent(emailBody)}`

    const showOverviewAccordion = isEditor || jurisdictionRichTextHasPublicContent(currentJurisdiction.checklistHtml)
    const showKeyInfoAccordion = isEditor || jurisdictionRichTextHasPublicContent(currentJurisdiction.lookOutHtml)
    const showTimelinesAndDeliverablesAccordion =
      isEditor || jurisdictionRichTextHasPublicContent(currentJurisdiction.timelineAndDeliverablesHtml)

    const hasAboutSnippets = jurisdictionAboutSnippetHasContent(
      currentJurisdiction.processingTimeHtml,
      currentJurisdiction.keyStagesHtml,
      currentJurisdiction.officeAddress
    )

    const showContactSection =
      isEditor ||
      jurisdictionRichTextHasPublicContent(currentJurisdiction.contactSummaryHtml) ||
      contactInfoBannerHasContent(
        currentJurisdiction.officeAddress,
        currentJurisdiction.officeHours,
        currentJurisdiction.officeTelephone,
        currentJurisdiction.officeEmail
      ) ||
      currentJurisdiction.contacts.length > 0
    return (
      <>
        <HeroBanner containerProps={{ pl: 8, pr: { base: 18, md: 8 }, py: 16 }}>
          <HighlightedLayout p={8} gap="18px" maxW={{ md: "calc((200% - var(--chakra-space-6)) / 3)", base: "full" }}>
            <Heading as="h1" mb={0} fontSize="2xl">
              {qualifiedName}
            </Heading>
            <Text fontSize="lg">{t("jurisdiction.heroBannerDescription", { jurisdictionName: qualifiedName })}</Text>
            <JurisdictionHeroLgWebsiteRow
              isEditor={isEditor}
              jurisdictionName={qualifiedName}
              persistedWebsiteUrl={currentJurisdiction.websiteUrl ?? ""}
            />
          </HighlightedLayout>
        </HeroBanner>
        {showAboutPage ? (
          <div className="space-y-8 divide-y divide-gray-200">
            {(hasAboutSnippets || isEditor) && (
              <Container maxW="container.lg" p={8}>
                {isEditor ? (
                  <JurisdictionAboutSnippetEditor />
                ) : (
                  <JurisdictionAboutSnippetCards jurisdiction={currentJurisdiction} />
                )}
              </Container>
            )}
            <Box w="full" bg="greys.grey03">
              <Container maxW="container.lg" py={10} px={8}>
                <Grid w="full" templateColumns={{ base: "1fr", md: "2fr 1fr" }} gap={8}>
                  <GridItem order={{ base: 2, md: 1 }} minW={0}>
                    <Flex as="section" direction="column" gap={2}>
                      <Heading id="jurisdiction-supported-description-heading" variant="yellowline" my={0}>
                        {t("jurisdiction.supportedSectionHeading")}
                      </Heading>
                      <JurisdictionRichText
                        {...richTextProps}
                        headingId="jurisdiction-supported-description-heading"
                        name={"descriptionHtml"}
                      />
                    </Flex>
                  </GridItem>
                  <GridItem order={{ base: 1, md: 2 }} minW={0}>
                    <JurisdictionMap
                      mapPosition={currentJurisdiction.mapPosition}
                      mapZoom={currentJurisdiction.mapZoom}
                      linePositions={currentJurisdiction.boundaryPoints}
                    />
                  </GridItem>
                  <GridItem colSpan={{ base: 1, md: 2 }} order={{ base: 3, md: 3 }} minW={0}>
                    <JurisdictionAboutCtaCards />
                  </GridItem>
                </Grid>
              </Container>
            </Box>
            <Container maxW="container.lg" py={16} px={8}>
              <Flex direction="column" gap={12}>
                <Accordion
                  display="flex"
                  flexDirection="column"
                  gap={4}
                  allowMultiple
                  defaultIndex={isEditor ? [0, 1, 2, 3] : [0]}
                >
                  {showOverviewAccordion && (
                    <JurisdictionAboutAccordionItem
                      headingId="jurisdiction-accordion-overview-heading"
                      title={t("jurisdiction.edit.accordion.overviewProcess")}
                      useYellowlineHeading
                      showTopSeparator={false}
                    >
                      <JurisdictionRichText
                        {...richTextProps}
                        headingId="jurisdiction-accordion-overview-heading"
                        name={"checklistHtml"}
                      />
                    </JurisdictionAboutAccordionItem>
                  )}
                  {showKeyInfoAccordion && (
                    <JurisdictionAboutAccordionItem
                      headingId="jurisdiction-accordion-keyinfo-heading"
                      title={t("jurisdiction.edit.accordion.keyInformation")}
                    >
                      <JurisdictionRichText
                        {...richTextProps}
                        headingId="jurisdiction-accordion-keyinfo-heading"
                        name={"lookOutHtml"}
                      />
                    </JurisdictionAboutAccordionItem>
                  )}
                  {showTimelinesAndDeliverablesAccordion && (
                    <JurisdictionAboutAccordionItem
                      headingId="jurisdiction-accordion-timelines-deliverables-heading"
                      title={t("jurisdiction.edit.accordion.timelinesAndDeliverables")}
                    >
                      <JurisdictionRichText
                        {...richTextProps}
                        headingId="jurisdiction-accordion-timelines-deliverables-heading"
                        name={"timelineAndDeliverablesHtml"}
                      />
                    </JurisdictionAboutAccordionItem>
                  )}
                  <JurisdictionAboutAccordionItem
                    headingId="jurisdiction-accordion-stepcode-heading"
                    title={t("jurisdiction.edit.stepCode.title")}
                  >
                    <Flex as="section" direction="column" gap={4}>
                      <Text fontSize="md" color="text.primary">
                        {t("jurisdiction.edit.stepCode.aboutPageDescription")}
                      </Text>
                      <Text fontSize="md" color="text.primary">
                        {t("jurisdiction.edit.stepCode.aboutPageNotice")}
                      </Text>

                      <VStack align="start" spacing={4} mt={4}>
                        <Heading as="h3" fontSize="lg">
                          {t(
                            "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.smallSimpleBuildings"
                          )}
                        </Heading>
                        <Text fontSize="md">
                          {t(
                            "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.smallSimpleBuildingsDescription"
                          )}
                        </Text>
                        <Text fontSize="md">
                          {t(
                            "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.part9BuildingsAreGenerally"
                          )}
                        </Text>
                        <UnorderedList pl={4}>
                          <ListItem>
                            {t(
                              "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.smallSimpleBuildingsCharacteristic1"
                            )}
                          </ListItem>
                          <ListItem>
                            {t(
                              "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.smallSimpleBuildingsCharacteristic2"
                            )}
                          </ListItem>
                        </UnorderedList>
                        <StepCodeRequirementsTable currentJurisdiction={currentJurisdiction} />
                        <Text fontSize="md">
                          {t(
                            "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.smallSimpleBuildingsLinkPrefix"
                          )}{" "}
                          <Link
                            as={RouterLink}
                            to={`/jurisdictions/${currentJurisdiction.slug}/step-code-requirements`}
                            color="text.link"
                            textDecoration="underline"
                            _hover={{ textDecoration: "none" }}
                          >
                            {t(
                              "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.checkStepCodesRequirementsInThisCommunity"
                            )}
                          </Link>
                          .
                        </Text>
                      </VStack>

                      <VStack align="start" spacing={4} mt={6}>
                        <Heading as="h3" fontSize="lg">
                          {t(
                            "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.largeComplexBuildings"
                          )}
                        </Heading>
                        <Text fontSize="md">
                          {t(
                            "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.largeComplexBuildingsDescription"
                          )}
                        </Text>
                        <Text fontSize="md">
                          {t(
                            "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.part3BuildingsAreGenerally"
                          )}
                        </Text>
                        <UnorderedList pl={4}>
                          <ListItem>
                            {t(
                              "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.largeComplexBuildingsCharacteristic1"
                            )}
                          </ListItem>
                          <ListItem>
                            {t(
                              "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.largeComplexBuildingsCharacteristic2"
                            )}
                          </ListItem>
                        </UnorderedList>
                        <Text fontSize="md">
                          {t(
                            "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.largeComplexBuildingsLinkPrefix"
                          )}{" "}
                          <Link
                            as={RouterLink}
                            to={`/jurisdictions/${currentJurisdiction.slug}/step-code-requirements`}
                            color="text.link"
                            textDecoration="underline"
                            _hover={{ textDecoration: "none" }}
                          >
                            {t(
                              "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.checkStepCodesRequirementsInThisCommunity"
                            )}
                          </Link>
                          .
                        </Text>
                      </VStack>
                    </Flex>
                  </JurisdictionAboutAccordionItem>
                </Accordion>
                <JurisdictionResourcesGridSection
                  jurisdiction={currentJurisdiction}
                  configureResourcesPath={configureResourcesPath}
                />
                <JurisdictionAboutCtaCards />
                {showContactSection && (
                  <Flex direction="column" gap={4}>
                    <Heading as="h2" id="jurisdiction-contact-summary-heading" variant="yellowline" my={0}>
                      {t("jurisdiction.contactInfo")}
                    </Heading>
                    <JurisdictionRichText
                      {...richTextProps}
                      headingId="jurisdiction-contact-summary-heading"
                      name={"contactSummaryHtml"}
                      editButtonPlacement="top"
                      editableEmptyFallback={
                        <CustomMessageBox
                          status={EFlashMessageStatus.info}
                          description={t("jurisdiction.edit.contactSummaryEmptyState")}
                        />
                      }
                    />
                    {isEditor ? (
                      <>
                        <JurisdictionContactInfoEditor qualifiedName={qualifiedName} />
                        <ContactGridEditor />
                      </>
                    ) : (
                      <>
                        <JurisdictionContactInfoBanner jurisdiction={currentJurisdiction} />
                        <ContactGrid contacts={currentJurisdiction.contacts} />
                      </>
                    )}
                  </Flex>
                )}
              </Flex>
            </Container>
          </div>
        ) : inboxEnabled ? (
          <Container maxW="container.lg" py={{ base: 6, md: 16 }} px={8}>
            <Box>
              <Heading as="h2" fontSize="2xl" fontWeight="bold" mb={6}>
                {t("jurisdiction.permittingInfoUnpublished.title")}
              </Heading>
              <Text fontSize="lg" mb={8}>
                {t("jurisdiction.permittingInfoUnpublished.description", { jurisdictionName: qualifiedName })}
              </Text>
              <RouterLinkButton to="/projects" variant="primary" size="lg">
                {t("jurisdiction.cta.apply.button")}
              </RouterLinkButton>
            </Box>
          </Container>
        ) : (
          <Container maxW="container.lg" py={{ base: 6, md: 16 }} px={8}>
            <Box>
              <Heading as="h2" fontSize="2xl" fontWeight="bold" mb={6}>
                {t("jurisdiction.notUsingBPH.title")}
              </Heading>
              <Text fontSize="lg" mb={2}>
                {t("jurisdiction.notUsingBPH.description")}
              </Text>
              <Text fontSize="lg" mb={8}>
                {t("jurisdiction.notUsingBPH.noInfo", { jurisdictionName: qualifiedName })}
              </Text>
              <Box bg="theme.blueLight" borderRadius="lg" p={8} mb={8}>
                <Heading as="h3" fontSize="xl" fontWeight="bold" mb={4}>
                  {t("jurisdiction.notUsingBPH.wantToUse.title")}
                </Heading>
                <Text fontSize="md" mb={2}>
                  {t("jurisdiction.notUsingBPH.wantToUse.description")}
                </Text>
                <Text fontSize="md" mb={6}>
                  {t("jurisdiction.notUsingBPH.wantToUse.emailButtonDescription")}
                </Text>
                <Button
                  as="a"
                  href={mailtoHref}
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowSquareOut />}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("jurisdiction.notUsingBPH.wantToUse.emailButtonText")}
                </Button>
              </Box>
            </Box>
          </Container>
        )}
      </>
    )
  }
)

interface IJurisdictionRichTextProps {
  jurisdiction: IJurisdiction
  control?: Control<TJurisdictionFieldValues>
  name: Extract<keyof TJurisdictionFieldValues, `${string}Html`>
  /** `id` of the section `<Heading>` — sets `aria-labelledby` on the editor wrapper for assistive tech. */
  headingId?: string
  editButtonPlacement?: "inline" | "top"
  editableEmptyFallback?: React.ReactNode
}

const JurisdictionRichText = observer(
  ({
    control,
    jurisdiction,
    name,
    headingId,
    editButtonPlacement,
    editableEmptyFallback,
  }: IJurisdictionRichTextProps) => {
    return (
      <Box
        p={1}
        sx={{
          ".tiptap-editor-readonly": {
            padding: 0,
          },
        }}
      >
        {control ? (
          <Box display="flex" flexDirection="column" border="1px dashed" borderColor="border.light" p={1}>
            <Controller
              render={({ field: { value, onChange } }) => (
                <JurisdictionEditorWithPreview
                  htmlValue={value}
                  onChange={onChange}
                  containerProps={headingId ? { "aria-labelledby": headingId } : undefined}
                  editButtonPlacement={editButtonPlacement}
                  editableEmptyFallback={editableEmptyFallback}
                />
              )}
              name={name}
              control={control}
            />
          </Box>
        ) : (
          <SafeTipTapDisplay htmlContent={jurisdiction[name]} />
        )}
      </Box>
    )
  }
)
