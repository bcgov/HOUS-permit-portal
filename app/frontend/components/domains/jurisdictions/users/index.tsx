import { Box, Button, Container, Flex, Heading, VStack } from "@chakra-ui/react"
import { CaretLeft } from "@phosphor-icons/react"
import { format } from "date-fns"
import { observer } from "mobx-react-lite"
import React from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { datefnsTableDateFormat } from "../../../../constants"
import { useJurisdiction } from "../../../../hooks/resources/use-jurisdiction"
import { useSearch } from "../../../../hooks/use-search"
import { IUser } from "../../../../models/user"
import { useMst } from "../../../../setup/root"
import { ErrorScreen } from "../../../shared/base/error-screen"
import { Paginator } from "../../../shared/base/inputs/paginator"
import { PerPageSelect } from "../../../shared/base/inputs/per-page-select"
import { LoadingScreen } from "../../../shared/base/loading-screen"
import { SharedSpinner } from "../../../shared/base/shared-spinner"
import { ToggleArchivedButton } from "../../../shared/buttons/toggle-archived-button"
import { SearchGrid } from "../../../shared/grid/search-grid"
import { SearchGridItem } from "../../../shared/grid/search-grid-item"
import { RouterLinkButton } from "../../../shared/navigation/router-link-button"
import { ManageUserMenu } from "../../../shared/user/manage-user-menu"
import { RoleTag } from "../../../shared/user/role-tag"
import { SubNavBar } from "../../navigation/sub-nav-bar"
import { GridHeaders } from "./grid-header"

export const JurisdictionUserIndexScreen = observer(function JurisdictionUserIndex() {
  const { t } = useTranslation()
  const { userStore } = useMst()
  const navigate = useNavigate()
  const { currentJurisdiction, error } = useJurisdiction()

  const {
    currentPage,
    totalPages,
    totalCount,
    countPerPage,
    handleCountPerPageChange,
    handlePageChange,
    isSearching,
    showArchived,
  } = userStore

  useSearch(userStore, [currentJurisdiction?.id, showArchived])

  if (error) return <ErrorScreen error={error} />
  if (!currentJurisdiction) return <LoadingScreen />

  const slug = currentJurisdiction.slug
  const usersCrumb = {
    href: `/jurisdictions/${slug}/users`,
    title: t("site.breadcrumb.users"),
  }
  const breadCrumbs = userStore.currentUser?.isSuperAdmin
    ? [
        { href: "/jurisdictions", title: t("site.breadcrumb.jurisdictions") },
        { href: `/jurisdictions/${slug}`, title: currentJurisdiction.name },
        usersCrumb,
      ]
    : [
        {
          href: `/jurisdictions/${slug}/configuration-management`,
          title: t("site.breadcrumb.configurationManagement"),
        },
        usersCrumb,
      ]

  return (
    <>
      <SubNavBar staticBreadCrumbs={breadCrumbs} />
      <Container maxW="container.lg" p={8} as={"main"}>
        <Button variant="link" onClick={() => navigate(-1)} leftIcon={<CaretLeft size={20} />} textDecoration="none">
          {t("ui.back")}
        </Button>
        <VStack alignItems={"flex-start"} spacing={5} w={"full"} h={"full"}>
          <Flex justifyContent={"space-between"} w={"full"} alignItems={"flex-end"}>
            <Box>
              <Heading as="h1">{currentJurisdiction?.qualifiedName}</Heading>
            </Box>
            <RouterLinkButton alignSelf="flex-end" to={"invite"}>
              {t("user.index.inviteButton")}
            </RouterLinkButton>
          </Flex>

          <SearchGrid
            templateColumns="160px 2fr 2fr repeat(3, 1fr)"
            searchModel={userStore}
            searchLabel={t("user.index.searchLabel")}
          >
            <GridHeaders />
            {isSearching ? (
              <Flex py="50" gridColumn={"span 6"}>
                <SharedSpinner />
              </Flex>
            ) : (
              userStore.tableUsers.map((u: IUser) => {
                return (
                  <Box key={u.id} className={"jurisdiction-user-index-grid-row"} role={"row"} display={"contents"}>
                    <SearchGridItem fontWeight={700}>{<RoleTag role={u.role} />}</SearchGridItem>
                    <SearchGridItem fontSize="sm">{u.email}</SearchGridItem>
                    <SearchGridItem fontSize="sm" maxWidth="300px" sx={{ wordBreak: "break-word" }}>
                      {u.name}
                    </SearchGridItem>
                    <SearchGridItem fontSize="sm">
                      {format(u.jurisdictionMembershipCreatedAt ?? u.createdAt, datefnsTableDateFormat)}
                    </SearchGridItem>
                    <SearchGridItem fontSize="sm">
                      {u.lastSignInAt ? format(u.lastSignInAt, datefnsTableDateFormat) : t("ui.never")}
                    </SearchGridItem>
                    <SearchGridItem>
                      <Flex justify="space-between" w="full">
                        <ManageUserMenu user={u} searchModel={userStore} />
                      </Flex>
                    </SearchGridItem>
                  </Box>
                )
              })
            )}
          </SearchGrid>
          <Flex w={"full"} justifyContent={"space-between"}>
            <PerPageSelect
              handleCountPerPageChange={handleCountPerPageChange}
              countPerPage={countPerPage}
              totalCount={totalCount}
            />
            <Paginator
              current={currentPage}
              total={totalCount}
              totalPages={totalPages}
              pageSize={countPerPage}
              handlePageChange={handlePageChange}
              showLessItems={true}
            />
          </Flex>

          <ToggleArchivedButton searchModel={userStore} mt={3} />
        </VStack>
      </Container>
    </>
  )
})
