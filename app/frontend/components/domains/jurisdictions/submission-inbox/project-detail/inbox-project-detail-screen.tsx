import { Container, Flex, Heading, IconButton, TabPanel, TabPanels, Tabs, Text } from "@chakra-ui/react"
import { CalendarBlank, CaretLeft, Chat, ClipboardText, SquaresFour, TrendUp, Users } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React, { useEffect, useMemo } from "react"
import { useTranslation } from "react-i18next"
import { Link as RouterLink, useParams } from "react-router-dom"
import { usePermitProject } from "../../../../../hooks/resources/use-permit-project"
import { useProjectDetailTabs } from "../../../../../hooks/use-project-detail-tabs"
import { useMst } from "../../../../../setup/root"
import { belowNavBarInFlow } from "../../../../../styles/nav-bar-offset"
import { CopyableValue } from "../../../../shared/base/copyable-value"
import { ErrorScreen } from "../../../../shared/base/error-screen"
import { LoadingScreen } from "../../../../shared/base/loading-screen"
import { ProjectStateTag } from "../../../../shared/permit-projects/project-state-tag"
import { ActivityTabPanelContent } from "../../../permit-project/activity-tab-panel-content"
import { PeopleTabPanelContent } from "../../../permit-project/people-tab-panel-content"
import { ITabItem, ProjectSidebarTabList } from "../../../permit-project/project-sidebar-tab-list"
import { InboxMeetingsTab } from "./inbox-meetings-tab"
import { InboxNotesTab } from "./inbox-notes-tab"
import { InboxOverviewTab } from "./inbox-overview-tab"
import { InboxPermitsTab } from "./inbox-permits-tab"

export const InboxProjectDetailScreen = observer(() => {
  const { currentPermitProject, error } = usePermitProject()
  const { jurisdictionId, permitProjectId } = useParams<{ jurisdictionId: string; permitProjectId: string }>()
  const { t } = useTranslation()
  const { siteConfigurationStore } = useMst()
  const projectMeetingsEnabled = Boolean(
    siteConfigurationStore.projectMeetingsEnabled && currentPermitProject?.jurisdiction?.projectMeetingsEnabled
  )
  // Derive from the URL, not store current — store lags during project switches and was redirecting to the wrong project.
  const inboxProjectBasePath =
    jurisdictionId && permitProjectId
      ? `/jurisdictions/${jurisdictionId}/submission-inbox/projects/${permitProjectId}`
      : null

  const TABS_DATA: ITabItem[] = useMemo(() => {
    if (!inboxProjectBasePath) return []
    return [
      {
        label: t("submissionInbox.projectDetail.overview"),
        icon: SquaresFour,
        to: `${inboxProjectBasePath}/overview`,
        tabIndex: 0,
      },
      {
        label: t("submissionInbox.projectDetail.permits"),
        icon: ClipboardText,
        to: `${inboxProjectBasePath}/permits`,
        tabIndex: 1,
      },
      {
        label: t("submissionInbox.projectDetail.people"),
        icon: Users,
        to: `${inboxProjectBasePath}/people`,
        tabIndex: 2,
      },
      {
        label: t("submissionInbox.projectDetail.notes"),
        icon: Chat,
        to: `${inboxProjectBasePath}/notes`,
        tabIndex: 3,
      },
      {
        label: t("submissionInbox.projectDetail.activity"),
        icon: TrendUp,
        to: `${inboxProjectBasePath}/activity`,
        tabIndex: 4,
      },
      ...(projectMeetingsEnabled
        ? [
            {
              label: t("submissionInbox.projectDetail.meetings"),
              icon: CalendarBlank,
              to: `${inboxProjectBasePath}/meetings`,
              tabIndex: 5,
            },
          ]
        : []),
    ]
  }, [inboxProjectBasePath, projectMeetingsEnabled, t])

  const { projectMatchesRoute, tabIndex, handleTabChange, isPending } = useProjectDetailTabs({
    basePath: inboxProjectBasePath,
    tabs: TABS_DATA,
    routeProjectId: permitProjectId,
    currentProjectId: currentPermitProject?.id,
    replaceOnTabChange: true,
  })

  useEffect(() => {
    if (currentPermitProject) {
      currentPermitProject.markAsViewed()
    }
  }, [currentPermitProject])

  if (error) return <ErrorScreen error={error} />
  if (!projectMatchesRoute && !error) return <LoadingScreen />
  if (!currentPermitProject) return <Text>{t("permitProject.details.notFound")}</Text>

  return (
    <Flex direction="column" {...belowNavBarInFlow} minH={0} minW={0} overflow="hidden">
      <Flex flexShrink={0} align="center" py={6} borderBottom="1px" borderColor="border.light" bg="greys.white">
        <Container maxW="container.lg">
          <Flex align="center">
            <IconButton
              as={RouterLink}
              to={`/jurisdictions/${jurisdictionId}/submission-inbox`}
              aria-label={t("submissionInbox.projectDetail.backToInbox")}
              icon={<CaretLeft size={24} />}
              variant="ghost"
              mr={2}
            />
            <Flex direction="column" align="flex-start" gap={2} minW={0}>
              <Text
                fontSize="xs"
                fontWeight="medium"
                color="text.secondary"
                textTransform="uppercase"
                letterSpacing="wider"
              >
                {t("permitProject.overview.number")}
              </Text>
              <CopyableValue
                value={currentPermitProject.number}
                spacing={2}
                iconButtonProps={{ color: "text.secondary", "aria-label": t("ui.copyValue") }}
                CustomDisplay={({ value }) => (
                  <Heading as="h1" fontWeight={700} fontSize="3xl" mb={0} noOfLines={1}>
                    {value}
                  </Heading>
                )}
              />
              {currentPermitProject.shortAddress && <Text fontSize="lg">{currentPermitProject.shortAddress}</Text>}
              <ProjectStateTag state={currentPermitProject.state} />
            </Flex>
          </Flex>
        </Container>
      </Flex>
      <Tabs
        w="full"
        flex={1}
        minH={0}
        minW={0}
        index={tabIndex}
        onChange={handleTabChange}
        display="flex"
        isLazy
        variant="sidebar"
      >
        <ProjectSidebarTabList p={0} tabsData={TABS_DATA} />
        <TabPanels flex={1} minH={0} minW={0} overflow="hidden" display="flex" flexDirection="column">
          <TabPanel flex={1} minH={0} minW={0} display="flex" flexDirection="column" overflow="hidden">
            {isPending ? <LoadingScreen /> : <InboxOverviewTab permitProject={currentPermitProject} />}
          </TabPanel>
          <TabPanel flex={1} minH={0} minW={0} display="flex" flexDirection="column" overflow="hidden">
            {isPending ? <LoadingScreen /> : <InboxPermitsTab permitProject={currentPermitProject} />}
          </TabPanel>
          <TabPanel flex={1} minH={0} minW={0} display="flex" flexDirection="column" overflow="hidden">
            {isPending ? <LoadingScreen /> : <PeopleTabPanelContent permitProject={currentPermitProject} readOnly />}
          </TabPanel>
          <TabPanel flex={1} minH={0} minW={0} display="flex" flexDirection="column" overflow="hidden">
            {isPending ? <LoadingScreen /> : <InboxNotesTab permitProject={currentPermitProject} />}
          </TabPanel>
          <TabPanel flex={1} minH={0} minW={0} display="flex" flexDirection="column" overflow="hidden">
            {isPending ? <LoadingScreen /> : <ActivityTabPanelContent permitProject={currentPermitProject} fromInbox />}
          </TabPanel>
          {projectMeetingsEnabled && (
            <TabPanel flex={1} minH={0} minW={0} display="flex" flexDirection="column" overflow="hidden">
              {isPending ? <LoadingScreen /> : <InboxMeetingsTab permitProject={currentPermitProject} />}
            </TabPanel>
          )}
        </TabPanels>
      </Tabs>
    </Flex>
  )
})
