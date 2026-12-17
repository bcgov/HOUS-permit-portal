import {
  Box,
  Button,
  Divider,
  Flex,
  HStack,
  Heading,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Spacer,
  Text,
  useDisclosure,
} from "@chakra-ui/react"
import { ArrowsClockwise, CaretDown, CaretRight, CaretUp, Info, NotePencil, Swap, Users } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React, { useEffect, useRef, useState } from "react"
import { useController, useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useNavigate, useSearchParams } from "react-router-dom"
import { usePermitApplication } from "../../../hooks/resources/use-permit-application"
import { stickyBelowNavBar } from "../../../styles/nav-bar-offset"
import { EPermitApplicationStatus } from "../../../types/enums"
import { CopyableValue } from "../../shared/base/copyable-value"
import { ErrorScreen } from "../../shared/base/error-screen"
import { LoadingScreen } from "../../shared/base/loading-screen"
import { NotFoundScreen } from "../../shared/base/not-found-screen"
import { EditableInputWithControls } from "../../shared/editable-input-with-controls"
import { RouterLinkButton } from "../../shared/navigation/router-link-button"
import { BrowserSearchPrompt } from "../../shared/permit-applications/browser-search-prompt"
import { PermitApplicationStatusTag } from "../../shared/permit-applications/permit-application-status-tag"
import { RequirementForm } from "../../shared/permit-applications/requirement-form"
import { ReviewAndSendRequestsScreen } from "../../shared/revisions/review-and-send-requests-screen"
import { ApplicationPeoplePanel } from "./application-people-panel"
import { ChecklistSideBar } from "./checklist-sidebar"
import { BlockCollaboratorAssignmentManagement } from "./collaborator-management/block-collaborator-assignment-management"
import { CollaboratorsSidebar } from "./collaborator-management/collaborators-sidebar"
import { useCollaborationAssignmentNodes } from "./collaborator-management/hooks/use-collaboration-assignment-nodes"
import { ContactSummaryModal } from "./contact-summary-modal"
import { RevisionSideBar } from "./revision-sidebar"
import { SubmissionDownloadModal } from "./submission-download-modal"

interface IReferenceNumberForm {
  referenceNumber?: string
}

export const ReviewPermitApplicationScreen = observer(() => {
  const { currentPermitApplication, error } = usePermitApplication({ review: true })
  const { t } = useTranslation()
  const formRef = useRef(null)
  const { requirementBlockAssignmentNodes, updateRequirementBlockAssignmentNode } = useCollaborationAssignmentNodes({
    formRef,
  })
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isReviewingSend = searchParams.get("review-and-send") === "true"
  const pushedReviewSend = useRef(false)
  const { control, reset, handleSubmit } = useForm<IReferenceNumberForm>({
    defaultValues: {
      referenceNumber: currentPermitApplication?.referenceNumber || "",
    },
  })

  const {
    field: { value: referenceNumber, onChange: onReferenceNumberChange },
  } = useController<IReferenceNumberForm>({ control, name: "referenceNumber" })
  const [referenceNumberSnapshot, setReferenceNumberSnapshot] = useState<null | string>(null)

  const [completedBlocks, setCompletedBlocks] = useState({})

  const { isOpen: isContactsOpen, onOpen: onContactsOpen, onClose: onContactsClose } = useDisclosure()

  const [hideRevisionList, setHideRevisionList] = useState(false)
  const [isRetriggeringWebhook, setIsRetriggeringWebhook] = useState(false)
  const [isStartingReview, setIsStartingReview] = useState(false)
  const [peopleOpen, setPeopleOpen] = useState(false)

  const sendRevisionContainerRef = useRef<HTMLDivElement | null>(null)

  const permitHeaderRef = useRef()

  useEffect(() => {
    reset({ referenceNumber: currentPermitApplication?.referenceNumber || "" })
  }, [currentPermitApplication?.referenceNumber])

  useEffect(() => {
    if (currentPermitApplication) {
      currentPermitApplication.markAsViewed()
    }
  }, [currentPermitApplication])

  useEffect(() => {
    if (!currentPermitApplication) return
    void currentPermitApplication.fetchProjectGrants()
  }, [currentPermitApplication?.id])

  useEffect(() => {
    const container = document.getElementById("permitApplicationFieldsContainer")
    if (!container) return

    if (currentPermitApplication?.revisionMode) {
      container.classList.add("revision-mode")
    } else {
      container.classList.remove("revision-mode")
    }
  }, [currentPermitApplication?.revisionMode])

  useEffect(() => {
    if (!isReviewingSend) pushedReviewSend.current = false
  }, [isReviewingSend])

  const openReviewSend = () => {
    pushedReviewSend.current = true
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.set("review-and-send", "true")
      return next
    })
  }

  const closeReviewSend = () => {
    if (pushedReviewSend.current) {
      pushedReviewSend.current = false
      navigate(-1)
      return
    }
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete("review-and-send")
        return next
      },
      { replace: true }
    )
  }

  if (error) return <ErrorScreen error={error} />
  if (!currentPermitApplication?.isFullyLoaded) return <LoadingScreen />

  const { tagsOrNickname, reviewFormattedFormJson, number, revisionMode, setRevisionMode } = currentPermitApplication

  const onSaveReferenceNumber = handleSubmit(async ({ referenceNumber: referenceNumberToSave }) => {
    if (referenceNumber === referenceNumberSnapshot) {
      return
    }

    try {
      const response = await currentPermitApplication.update({
        referenceNumber: referenceNumberToSave,
        review: true,
      })

      !response.ok && onReferenceNumberChange(referenceNumberSnapshot)
    } catch (e) {
      onReferenceNumberChange(referenceNumberSnapshot)
    }
  })

  const handleRetriggerWebhook = async () => {
    if (!currentPermitApplication) return

    setIsRetriggeringWebhook(true)
    try {
      const response = await currentPermitApplication.retriggerSubmissionWebhook()
      if (response.ok) {
        console.log("Submission webhook retriggered successfully")
      } else {
        console.error("Error retriggering submission webhook")
      }
    } catch (error) {
      console.error("Error retriggering submission webhook:", error)
    } finally {
      setIsRetriggeringWebhook(false)
    }
  }
  // @ts-ignore
  const permitHeaderHeight = permitHeaderRef?.current?.offsetHeight ?? 0

  const isMeetingDraft = currentPermitApplication.isNewDraft && currentPermitApplication.hasActiveProjectMeeting
  if (currentPermitApplication.isNewDraft && !isMeetingDraft) {
    return <NotFoundScreen />
  }

  // Form fields: locked except while actively in_review (combineChangeMarkers disables
  // inputs then; revision buttons still need FormIO not globally readOnly).
  // Once revisions are requested, keep FormIO readOnly until revisionMode — then drop it
  // so revision buttons are clickable; fields stay locked via combineChangeMarkers.
  const isReadOnly =
    currentPermitApplication.isReviewReadOnly ||
    isMeetingDraft ||
    (currentPermitApplication.isRevisionsRequested && !revisionMode)
  // Revision sidebar / "request revisions" chrome — available during and after review.
  const canManageRevisions = currentPermitApplication.isInReview || currentPermitApplication.isRevisionsRequested
  const canStartReview =
    currentPermitApplication.status === EPermitApplicationStatus.newlySubmitted ||
    currentPermitApplication.status === EPermitApplicationStatus.resubmitted
  const jurisdictionSlug = currentPermitApplication.jurisdiction?.slug
  const parentProjectPath =
    currentPermitApplication.projectId && jurisdictionSlug
      ? `/jurisdictions/${jurisdictionSlug}/submission-inbox/projects/${currentPermitApplication.projectId}/overview`
      : "/projects"

  const handleStartReview = async () => {
    setIsStartingReview(true)
    try {
      await currentPermitApplication.transitionStatus("in_review")
    } finally {
      setIsStartingReview(false)
    }
  }

  return (
    <Box as="main" id="reviewing-permit-application">
      <Flex
        id="permitHeader"
        direction="column"
        position="sticky"
        {...stickyBelowNavBar()}
        zIndex={12}
        ref={permitHeaderRef}
      >
        <Flex
          w="full"
          px={6}
          py={3}
          bg="theme.blue"
          color="greys.white"
          flexWrap="wrap"
          justify="space-between"
          align="flex-start"
          columnGap={4}
          rowGap={3}
        >
          <HStack gap={4} align="flex-start" flexShrink={0} minW="max-content">
            <PermitApplicationStatusTag status={currentPermitApplication.status} />
            <Flex direction="column">
              <Heading fontSize="xl" as="h3" whiteSpace="nowrap">
                {currentPermitApplication.nickname}
              </Heading>
              <Text whiteSpace="nowrap">{tagsOrNickname}</Text>
              <HStack columnGap={4} rowGap={1} align="center">
                <CopyableValue whiteSpace="nowrap" value={number} label={t("permitApplication.fields.number")} />
                <HStack flexShrink={0} sx={{ svg: { fill: "theme.yellow" } }}>
                  <Text whiteSpace="nowrap" flexShrink={0}>
                    {t("permitApplication.referenceNumber")}:
                  </Text>
                  <EditableInputWithControls
                    size={"xs"}
                    value={referenceNumber}
                    onChange={onReferenceNumberChange}
                    onEdit={() => setReferenceNumberSnapshot(referenceNumber)}
                    onSubmit={() => onSaveReferenceNumber()}
                    editablePreviewProps={{
                      mb: 0,
                    }}
                    editableInputProps={{
                      "aria-label": "Edit Reference Number",
                      bg: "white",
                      color: "text.primary",
                      width: "calc(10ch + 1.5em)",
                    }}
                    controlsProps={{
                      saveButtonProps: { variant: "primaryInverse", textContent: t("ui.onlySave") },
                      cancelButtonProps: { variant: "secondaryInverse" },
                    }}
                    aria-label={"Edit Reference Number"}
                    onCancel={(previousValue) => onReferenceNumberChange(previousValue)}
                  />
                </HStack>
              </HStack>
            </Flex>
          </HStack>
          <Flex direction="column" align="flex-end" flex="1 1 18rem" minW="12rem" maxW="100%" ml="auto">
            <Flex wrap="wrap" justify="flex-end" align="center" gap={2} w="full">
              <BrowserSearchPrompt />
              <Button variant="ghost" leftIcon={<Info size={20} />} color="white" onClick={onContactsOpen}>
                {t("permitApplication.show.contactsSummary")}
              </Button>
              <Button variant="primary" leftIcon={<Users />} onClick={() => setPeopleOpen((open) => !open)}>
                {t("permitApplication.people.buttonWithCount", {
                  count: currentPermitApplication.grantedPeopleCount,
                })}
              </Button>
              <SubmissionDownloadModal permitApplication={currentPermitApplication} review />
              <RouterLinkButton to={parentProjectPath} variant="default" rightIcon={<CaretRight />}>
                {t("permitApplication.show.goToProject")}
              </RouterLinkButton>
              <Button rightIcon={<CaretRight />} onClick={() => navigate(-1)}>
                {t("ui.back")}
              </Button>
            </Flex>
            {currentPermitApplication.isSubmitted && currentPermitApplication.jurisdiction.externalApiEnabled && (
              <Menu>
                <MenuButton as={Button} variant="tertiaryInverse" rightIcon={<CaretDown />}>
                  {t("ui.options")}
                </MenuButton>
                <MenuList>
                  <MenuItem
                    icon={<ArrowsClockwise size={16} />}
                    onClick={handleRetriggerWebhook}
                    isDisabled={isRetriggeringWebhook}
                    color="text.primary"
                  >
                    {isRetriggeringWebhook
                      ? t("permitApplication.show.retriggeringWebhook")
                      : t("permitApplication.show.retriggerWebhook")}
                  </MenuItem>
                </MenuList>
              </Menu>
            )}
          </Flex>
        </Flex>
        {canManageRevisions && revisionMode && !isReviewingSend && (
          <Flex
            position="sticky"
            zIndex={11}
            w="full"
            pl={currentPermitApplication.isRevisionsRequested ? 0 : 4}
            pr={currentPermitApplication.isRevisionsRequested ? 6 : 4}
            py={2}
            bg={currentPermitApplication.isRevisionsRequested ? "semantic.success" : "theme.yellow"}
            color={currentPermitApplication.isRevisionsRequested ? "white" : undefined}
            justify="flex-start"
            align="center"
            gap={currentPermitApplication.isRevisionsRequested ? 0 : 4}
            top={permitHeaderHeight}
          >
            {currentPermitApplication.isRevisionsRequested ? (
              <>
                <Flex width="sidebar.revisionWidth" align="center" pl={8} pr={3} flexShrink={0} alignSelf="stretch">
                  <Text fontSize="md" fontWeight="bold" lineHeight="short">
                    {t("permitApplication.show.requestsSent")}
                  </Text>
                  <Spacer />
                  <Button
                    fontSize="sm"
                    h={8}
                    px={3}
                    variant="secondary"
                    color="white"
                    borderColor="white"
                    bg="transparent"
                    fontWeight="normal"
                    _hover={{ bg: "whiteAlpha.200", color: "white" }}
                    rightIcon={hideRevisionList ? <CaretDown /> : <CaretUp />}
                    onClick={() => setHideRevisionList((cur) => !cur)}
                  >
                    {hideRevisionList
                      ? t("permitApplication.show.showRequests")
                      : t("permitApplication.show.hideRequests")}
                  </Button>
                </Flex>
                <Text flex={1} fontSize="md" lineHeight="short" pl={4}>
                  {t("permitApplication.show.requestsSentLocked")}
                </Text>
                <Button
                  variant="secondary"
                  bg="white"
                  color="text.primary"
                  borderColor="white"
                  flexShrink={0}
                  ml={4}
                  _hover={{ bg: "white", color: "text.primary" }}
                  onClick={() => setRevisionMode(false)}
                >
                  {t("permitApplication.show.revision.saveAndExit")}
                </Button>
              </>
            ) : (
              <>
                <Flex width={"sidebar.revisionWidth"} align="center" gap={2}>
                  <NotePencil size={24} />
                  <Heading fontSize="lg" mt={2} color="inherit">
                    {t("permitApplication.show.addingRequests")}
                  </Heading>
                  <Spacer />
                  <Button
                    fontSize="sm"
                    h={8}
                    p={1}
                    variant="secondary"
                    rightIcon={hideRevisionList ? <CaretDown /> : <CaretUp />}
                    onClick={() => setHideRevisionList((cur) => !cur)}
                  >
                    {hideRevisionList ? t("permitApplication.show.showList") : t("permitApplication.show.hideList")}
                  </Button>
                  <Divider orientation="vertical" height="24px" mx={4} borderColor="greys.grey01" />
                </Flex>
                <Flex align="center" gap={2} flex={1} justify="flex-end" ref={sendRevisionContainerRef}></Flex>
              </>
            )}
          </Flex>
        )}
      </Flex>
      <Flex id="sidebar-and-form-container" align="flex-start" w="full">
        {isReviewingSend ? (
          <ReviewAndSendRequestsScreen
            permitApplication={currentPermitApplication}
            onBack={closeReviewSend}
            onExitRevisionMode={() => {
              setRevisionMode(false)
              closeReviewSend()
            }}
          />
        ) : (
          <>
            {canManageRevisions && revisionMode && !hideRevisionList ? (
              <RevisionSideBar
                permitApplication={currentPermitApplication}
                onCancel={() => setRevisionMode(false)}
                onReviewSend={openReviewSend}
                sendRevisionContainerRef={sendRevisionContainerRef}
              />
            ) : (
              <ChecklistSideBar permitApplication={currentPermitApplication} completedBlocks={completedBlocks} />
            )}
            {reviewFormattedFormJson && (
              <Flex
                flex={1}
                direction="column"
                minW={0}
                pt={8}
                position={"relative"}
                id="permitApplicationFieldsContainer"
                gap={8}
              >
                <RequirementForm
                  formRef={formRef}
                  permitApplication={currentPermitApplication}
                  onCompletedBlocksChange={setCompletedBlocks}
                  showHelpButton
                  readOnly={isReadOnly}
                  sideOffset={peopleOpen ? 360 : 0}
                  renderTopButtons={() => {
                    const collaboratorsButton = (
                      <CollaboratorsSidebar
                        permitApplication={currentPermitApplication}
                        triggerButtonProps={{
                          variant: "secondary",
                        }}
                      />
                    )

                    if (canManageRevisions) {
                      return (
                        <HStack spacing={6}>
                          {!revisionMode && (
                            <Button variant="callout" leftIcon={<NotePencil />} onClick={() => setRevisionMode(true)}>
                              {currentPermitApplication.isRevisionsRequested
                                ? t("permitApplication.show.viewRevisionRequests")
                                : t("permitApplication.show.requestRevisions")}{" "}
                              {currentPermitApplication?.latestRequestPackageCount > 0 &&
                                `(${currentPermitApplication.latestRequestPackageCount})`}
                            </Button>
                          )}
                          {collaboratorsButton}
                        </HStack>
                      )
                    }

                    return (
                      <HStack spacing={6}>
                        {canStartReview && (
                          <Button
                            variant="callout"
                            leftIcon={<Swap />}
                            onClick={handleStartReview}
                            isLoading={isStartingReview}
                            loadingText={t("permitApplication.show.startingReview")}
                          >
                            {t("permitApplication.show.readyForReview")}
                          </Button>
                        )}
                        {collaboratorsButton}
                      </HStack>
                    )
                  }}
                  updateCollaborationAssignmentNodes={updateRequirementBlockAssignmentNode}
                  showResubmissionSummary
                />
              </Flex>
            )}
          </>
        )}
        {peopleOpen && (
          <ApplicationPeoplePanel
            permitApplication={currentPermitApplication}
            stickyHeaderHeight={permitHeaderHeight}
            readOnly
            onClose={() => setPeopleOpen(false)}
          />
        )}
      </Flex>
      {isContactsOpen && (
        <ContactSummaryModal
          isOpen={isContactsOpen}
          onOpen={onContactsOpen}
          onClose={onContactsClose}
          permitApplication={currentPermitApplication}
        />
      )}
      {requirementBlockAssignmentNodes.map((requirementBlockAssignmentNode) => {
        return (
          <BlockCollaboratorAssignmentManagement
            key={requirementBlockAssignmentNode.requirementBlockId}
            requirementBlockAssignmentNode={requirementBlockAssignmentNode}
            permitApplication={currentPermitApplication}
          />
        )
      })}
    </Box>
  )
})
