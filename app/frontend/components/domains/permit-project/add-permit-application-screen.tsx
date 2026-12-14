import {
  Box,
  Button,
  Checkbox,
  Container,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  Heading,
  Input,
  InputGroup,
  InputLeftElement,
  Link,
  ListItem,
  Text,
  UnorderedList,
} from "@chakra-ui/react"
import { ArrowSquareOut, CaretLeft, MagnifyingGlass } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React, { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { usePermitProject } from "../../../hooks/resources/use-permit-project"
import { useTemplateVersions } from "../../../hooks/resources/use-template-versions"
import { ITemplateVersion } from "../../../models/template-version"
import { useMst } from "../../../setup/root"
import { permitApplicationInfoPath } from "../../../utils/permit-application-info-path"
import { groupTemplateVersionsByCategory } from "../../../utils/template-version-grouping"
import { ErrorScreen } from "../../shared/base/error-screen"
import { LoadingScreen } from "../../shared/base/loading-screen"
import { Editor } from "../../shared/editor/editor"
import { RouterLinkButton } from "../../shared/navigation/router-link-button"
import ProjectInfoRow from "../../shared/project/project-info-row"

export const AddPermitApplicationToProjectScreen = observer(() => {
  const { t } = useTranslation()
  const { currentPermitProject, error } = usePermitProject()
  const { siteConfigurationStore } = useMst()
  const navigate = useNavigate()
  const {
    templateVersions,
    error: templateError,
    isLoading,
  } = useTemplateVersions({
    customErrorMessage: t("errors.fetchBuildingPermits"),
    jurisdictionId: currentPermitProject?.jurisdiction?.id,
  })

  const [selectedTemplateVersionIds, setSelectedTemplateVersionIds] = useState<string[]>([])
  const [query, setQuery] = useState("")
  const [note, setNote] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  // A member without add access is sent back. Review staff who are not members
  // have no currentUserAccess and still add here, with a note for the submitter.
  const projectLoaded = !!currentPermitProject?.isFullyLoaded
  const loadedAccess = projectLoaded ? currentPermitProject?.currentUserAccess : null
  const memberCannotAdd = !!loadedAccess && !loadedAccess.addApplication
  const showCreationMessage = !!currentPermitProject && !currentPermitProject.currentUserAccess?.addApplication

  useEffect(() => {
    if (!memberCannotAdd || !currentPermitProject) return
    navigate(`/projects/${currentPermitProject.id}`, { replace: true })
  }, [memberCannotAdd, currentPermitProject, navigate])

  const availableTemplates = templateVersions.filter((tv) => !tv.disabledByJurisdiction)
  const filteredTemplates = availableTemplates.filter((tv) => tv.matchesSearchQuery(query))
  const groupedTemplates = groupTemplateVersionsByCategory(filteredTemplates)
  const selectedTemplateVersions = useMemo(
    () =>
      templateVersions.filter(
        (templateVersion) =>
          !templateVersion.disabledByJurisdiction && selectedTemplateVersionIds.includes(templateVersion.id)
      ),
    [selectedTemplateVersionIds, templateVersions]
  )
  const selectedTemplatesRequireProjectMeeting = selectedTemplateVersions.some(
    (templateVersion) => templateVersion.requiresProjectMeeting
  )
  // Review staff adding permits as the jurisdiction skip this step.
  const shouldOfferProjectMeetingAfterAdd =
    selectedTemplatesRequireProjectMeeting &&
    !!currentPermitProject?.currentUserAccess?.manageMeetings &&
    !currentPermitProject?.activeProjectMeeting &&
    siteConfigurationStore.projectMeetingsEnabled &&
    (currentPermitProject?.jurisdiction?.projectMeetingsEnabled ?? false)

  const toggleSelection = (templateVersionId: string) => {
    setSelectedTemplateVersionIds((prev) =>
      prev.includes(templateVersionId) ? prev.filter((id) => id !== templateVersionId) : [...prev, templateVersionId]
    )
  }

  const onSubmit = async () => {
    if (!currentPermitProject) return

    try {
      setIsSubmitting(true)
      const params = selectedTemplateVersions.map((templateVersion) => ({
        templateVersionId: templateVersion.id,
        jurisdictionId: currentPermitProject.jurisdiction?.id,
      }))
      const response = await (currentPermitProject as any).bulkCreatePermitApplications(
        params,
        showCreationMessage ? note : undefined
      )
      if (response?.ok) {
        currentPermitProject.resetIsFullyLoaded()
        if (shouldOfferProjectMeetingAfterAdd) {
          const params = new URLSearchParams({
            source: "add-permits",
            count: selectedTemplateVersions.length.toString(),
            requiresMeeting: "true",
          })
          navigate(`/projects/${currentPermitProject.id}/meetings/new?${params.toString()}`)
        } else {
          navigate(`/projects/${currentPermitProject.id}`)
        }
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const clearSelection = () => {
    setSelectedTemplateVersionIds([])
  }

  if (error) return <ErrorScreen error={error} />
  if (templateError) return <ErrorScreen error={templateError} />
  if (!projectLoaded) return <LoadingScreen />
  if (memberCannotAdd) return null

  return (
    <Container maxW="container.lg" py={10}>
      <Flex direction="column" gap={6}>
        <RouterLinkButton
          variant="link"
          to={`/projects/${currentPermitProject?.id}`}
          leftIcon={<CaretLeft size={24} />}
        >
          {t("permitProject.backToProject")}
        </RouterLinkButton>
        <Heading>{t("permitProject.addPermits.title")}</Heading>
      </Flex>

      {/* Before you begin */}

      <Flex as="section" direction="column" gap={4} mb={8}>
        <Box w={{ base: "full", md: "50%" }}>
          <Heading as="h2" variant="yellowline">
            {t("permitProject.addPermits.beforeYouBegin.heading")}
          </Heading>

          <Text>{t("permitProject.addPermits.beforeYouBegin.intro")}</Text>

          <UnorderedList ml="0" spacing={2}>
            <ListItem>{t("permitProject.addPermits.beforeYouBegin.bcBuildingCode")}</ListItem>
            <ListItem>{t("permitProject.addPermits.beforeYouBegin.localZoningBylaws")}</ListItem>
            <ListItem>{t("permitProject.addPermits.beforeYouBegin.ocp")}</ListItem>
            <ListItem>{t("permitProject.addPermits.beforeYouBegin.dpaRules")}</ListItem>
          </UnorderedList>

          <Text>
            {t("permitProject.addPermits.beforeYouBegin.moreInfo")}{" "}
            <RouterLinkButton variant="link" to="/jurisdictions">
              {t("permitProject.addPermits.beforeYouBegin.findYourLocalJurisdiction")}
            </RouterLinkButton>
          </Text>
        </Box>

        <Box w={{ base: "full", md: "50%" }}>
          <Heading as="h2" variant="yellowline">
            {(t as any)("permitProject.addPermits.about.heading")}
          </Heading>
          <Text mb={2}>{(t as any)("permitProject.addPermits.about.p1")}</Text>
          <Text>{(t as any)("permitProject.addPermits.about.p2")}</Text>
        </Box>

        <Box w={{ base: "full", md: "50%" }}>
          <Heading as="h2" variant="yellowline">
            {t("permitProject.addPermits.projectInformation.heading")}
          </Heading>

          <Flex direction="column" mt={4}>
            <ProjectInfoRow
              label={t("permitProject.addPermits.projectInformation.title")}
              value={currentPermitProject?.title}
              isBold
            />
            <ProjectInfoRow
              label={t("permitProject.addPermits.projectInformation.address")}
              value={currentPermitProject?.fullAddress}
            />
            <ProjectInfoRow
              label={t("permitProject.addPermits.projectInformation.pid")}
              subLabel={t("permitProject.overview.parcelIdentifier")}
              value={currentPermitProject?.pid}
            />
          </Flex>
        </Box>

        {showCreationMessage && (
          <Box w={{ base: "full", md: "50%" }}>
            <Heading as="h2" variant="yellowline">
              {t("permitProject.addPermits.messageForSubmitter.heading")}
            </Heading>
            <FormControl>
              <FormLabel>{t("permitProject.addPermits.messageForSubmitter.label")}</FormLabel>
              <Editor
                htmlValue={note}
                onChange={setNote}
                shouldContainRichTextToolbarItem={(item) => item !== "image"}
              />
              <FormHelperText>{t("permitProject.addPermits.messageForSubmitter.helper")}</FormHelperText>
            </FormControl>
          </Box>
        )}

        <Box>
          <Heading as="h2" variant="yellowline">
            {t("permitProject.addPermits.permits.heading")}
          </Heading>

          {/* Search bar */}
          <InputGroup mb={6} maxW="full">
            <InputLeftElement pointerEvents="none">
              <MagnifyingGlass />
            </InputLeftElement>
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("ui.search")} bg="white" />
          </InputGroup>

          {/* Action controls above the template list */}
          <Flex w="full" gap={4} mb={4}>
            <Button variant="secondary" onClick={clearSelection} isDisabled={selectedTemplateVersions.length === 0}>
              {t("ui.clearSelection")}
            </Button>
            <AddPermitsFAB
              onClick={onSubmit}
              count={selectedTemplateVersions.length}
              disabled={isSubmitting || selectedTemplateVersions.length === 0 || isLoading}
              label={t("permitProject.addPermits.title")}
            />
          </Flex>

          {isLoading ? (
            <Text color="text.secondary">{t("ui.loading")}</Text>
          ) : (
            <Flex direction="column" gap={8}>
              {groupedTemplates.map((group) => (
                <Box key={group.id}>
                  <Heading as="h3" fontSize="lg" mb={4}>
                    {group.label}
                  </Heading>
                  <Flex gap={6} wrap="wrap">
                    {group.templateVersions.map((tv: ITemplateVersion) => {
                      const checked = selectedTemplateVersionIds.includes(tv.id)
                      return (
                        <Box
                          key={tv.id}
                          onClick={() => toggleSelection(tv.id)}
                          borderRadius="lg"
                          p={6}
                          border="1px solid"
                          borderColor={checked ? "theme.blueAlt" : "border.light"}
                          bg="white"
                          w={{ base: "100%", md: "48%" }}
                          transition="all 0.2s ease-in-out"
                          _hover={{ bg: "hover.blue" }}
                          cursor="pointer"
                          display="flex"
                        >
                          <Flex direction="column" justify="space-between" align="start" gap={4} w="full">
                            <Box>
                              <Heading as="h4" fontSize="lg" mb={2}>
                                {tv.denormalizedTemplateJson?.nickname || tv.label}
                              </Heading>
                              <Text fontSize="sm" color="text.secondary">
                                {tv.denormalizedTemplateJson?.description}
                              </Text>
                            </Box>
                            <Flex w="full" align="flex-end" justify="space-between" gap={4}>
                              {tv.explainerPublished ? (
                                <Link
                                  href={permitApplicationInfoPath(
                                    tv.requirementTemplateId,
                                    currentPermitProject?.jurisdiction?.id,
                                    currentPermitProject?.fullAddress
                                  )}
                                  isExternal
                                  onClick={(event) => event.stopPropagation()}
                                  fontSize="sm"
                                  color="text.link"
                                  textDecoration="underline"
                                  display="inline-flex"
                                  alignItems="center"
                                >
                                  {t("requirementTemplate.explainer.publicPage.viewPermitInformation")}
                                  <ArrowSquareOut size={16} />
                                </Link>
                              ) : (
                                <Box />
                              )}
                              <Flex
                                align="center"
                                gap={2}
                                border="1px solid"
                                borderColor={checked ? "theme.blueAlt" : "border.light"}
                                bg="white"
                                px={4}
                                py={2}
                                borderRadius="md"
                                flexShrink={0}
                              >
                                <Checkbox
                                  isChecked={checked}
                                  onChange={() => toggleSelection(tv.id)}
                                  pointerEvents="none"
                                />
                                <Text fontWeight="medium">{t("permitProject.addPermits.addToProject")}</Text>
                              </Flex>
                            </Flex>
                          </Flex>
                        </Box>
                      )
                    })}
                  </Flex>
                </Box>
              ))}
            </Flex>
          )}

          {/* Action controls below the template list */}
          <Flex w="full" gap={4} mt={8}>
            <Button variant="secondary" onClick={clearSelection} isDisabled={selectedTemplateVersions.length === 0}>
              {t("ui.clearSelection")}
            </Button>
            <AddPermitsFAB
              onClick={onSubmit}
              count={selectedTemplateVersions.length}
              disabled={isSubmitting || selectedTemplateVersions.length === 0 || isLoading}
              label={t("permitProject.addPermits.title")}
            />
          </Flex>
        </Box>
      </Flex>
    </Container>
  )
})

interface IAddPermitsFABProps {
  label: string
  count: number
  disabled?: boolean
  onClick: () => void
}

const AddPermitsFAB = ({ label, count, disabled, onClick }: IAddPermitsFABProps) => {
  return (
    <Button
      onClick={onClick}
      isDisabled={disabled}
      bg="theme.blue"
      color="white"
      _hover={{ bg: "theme.blueAlt" }}
      _disabled={{ opacity: 0.6, cursor: "not-allowed" }}
      borderRadius="md"
      px={6}
      h={10}
      display="inline-flex"
      alignItems="center"
      gap={3}
    >
      <Text>{label}</Text>
      <Flex as="span" align="center" justify="center" w={8} h={8} borderRadius="full" bg="rgba(255,255,255,0.25)">
        <Text fontWeight="bold">{count}</Text>
      </Flex>
    </Button>
  )
}
