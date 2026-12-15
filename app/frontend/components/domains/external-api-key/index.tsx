import { Box, Button, ButtonGroup, Container, Flex, Heading, Link, StackProps, VStack } from "@chakra-ui/react"
import { CaretLeft } from "@phosphor-icons/react"
import { format } from "date-fns"
import { observer } from "mobx-react-lite"
import React, { useEffect, useState } from "react"
import { Trans, useTranslation } from "react-i18next"
import { Outlet, useLocation, useNavigate } from "react-router-dom"
import { datefnsTableDateFormat } from "../../../constants"
import { useJurisdiction } from "../../../hooks/resources/use-jurisdiction"
import { IExternalApiKey } from "../../../models/external-api-key"
import { useMst } from "../../../setup/root"
import { EJurisdictionExternalApiState } from "../../../types/enums"
import { CalloutBanner } from "../../shared/base/callout-banner"
import { ErrorScreen } from "../../shared/base/error-screen"
import { LoadingScreen } from "../../shared/base/loading-screen"
import { SharedSpinner } from "../../shared/base/shared-spinner"
import { SearchGrid } from "../../shared/grid/search-grid"
import { SearchGridItem } from "../../shared/grid/search-grid-item"
import { RouterLinkButton } from "../../shared/navigation/router-link-button"
import { SubNavBar } from "../navigation/sub-nav-bar"
import { ExternalApiKeyStatusTag } from "./external-api-key-status-tag"
import { ApiKeysTableToolbar, GridHeaders } from "./grid-header"

interface IProps extends Partial<StackProps> {}

export const ExternalApiKeysIndexScreen = observer(function ExternalApiKeysIndexScreen({ ...containerProps }: IProps) {
  const { userStore } = useMst()
  const { currentUser } = userStore
  const { currentJurisdiction, error } = useJurisdiction()
  const [isFetching, setIsFetching] = useState(false)
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (currentJurisdiction) {
      ;(async () => {
        setIsFetching(true)

        await currentJurisdiction.fetchExternalApiKeys()

        setIsFetching(false)
      })()
    }
  }, [currentJurisdiction])

  if (error) return <ErrorScreen error={error} />
  if (!currentUser || !currentJurisdiction) return <LoadingScreen />

  const configurationManagementPath = `/jurisdictions/${currentJurisdiction.slug}/configuration-management`
  const apiSettingsCrumb = {
    href: `/jurisdictions/${currentJurisdiction.slug}/api-settings`,
    title: t("site.breadcrumb.apiSettings"),
  }
  const tailCrumb = location.pathname.endsWith("/create")
    ? { href: location.pathname, title: t("site.breadcrumb.create") }
    : location.pathname.endsWith("/manage")
      ? { href: location.pathname, title: t("site.breadcrumb.manage") }
      : null
  const pageCrumbs = tailCrumb ? [apiSettingsCrumb, tailCrumb] : [apiSettingsCrumb]
  const breadCrumbs = currentUser?.isSuperAdmin
    ? [
        { href: "/jurisdictions", title: t("site.breadcrumb.jurisdictions") },
        { href: `/jurisdictions/${currentJurisdiction.slug}`, title: currentJurisdiction.name },
        ...pageCrumbs,
      ]
    : [{ href: configurationManagementPath, title: t("site.breadcrumb.configurationManagement") }, ...pageCrumbs]
  const handleBack = () => {
    // Check for a history entry; default is the initial location
    if (location.key === "default") {
      navigate(configurationManagementPath)
    } else {
      navigate(-1)
    }
  }

  const externalApiKeys: IExternalApiKey[] = currentJurisdiction.externalApiKeys
  const externalApiEnabled = currentJurisdiction.externalApiEnabled
  const disableLinkClick = (e) => !externalApiEnabled && e.preventDefault()

  return (
    <>
      <SubNavBar staticBreadCrumbs={breadCrumbs} />
      <Container maxW="container.lg" p={8} as={"main"} h={"full"} w={"full"} {...containerProps}>
        <Button variant="link" onClick={handleBack} leftIcon={<CaretLeft size={20} />} textDecoration="none">
          {t("ui.back")}
        </Button>
        {/*This outlet will render the create/edit modal*/}
        <Outlet />
        <VStack alignItems={"flex-start"} spacing={5} w={"full"} h={"full"}>
          <Flex justifyContent={"space-between"} w={"full"} alignItems={"flex-end"}>
            <Box>
              <Heading as="h1">{currentJurisdiction?.qualifiedName}</Heading>
            </Box>
            <ButtonGroup gap={4}>
              {currentUser?.isManager && (
                <RouterLinkButton
                  alignSelf={"flex-end"}
                  variant={"secondary"}
                  to={"/api-settings/api-mappings"}
                  isDisabled={!externalApiEnabled}
                  onClick={disableLinkClick}
                >
                  {t("apiMappingsSetup.title")}
                </RouterLinkButton>
              )}
              <RouterLinkButton
                alignSelf={"flex-end"}
                variant={"primary"}
                to={"create"}
                isDisabled={!externalApiEnabled}
                onClick={disableLinkClick}
                replace
              >
                {t("externalApiKey.index.createExternalApiKey")}
              </RouterLinkButton>
            </ButtonGroup>
          </Flex>
          {currentJurisdiction?.externalApiState === EJurisdictionExternalApiState.gOff && currentUser.isManager && (
            <CalloutBanner
              type={"warning"}
              title={
                <>
                  {t("externalApiKey.index.disabledWarningTitle")}{" "}
                  <Link href={"mailto:" + t("site.contactEmail")} isExternal>
                    {t("site.contactEmail")}
                  </Link>
                </>
              }
            />
          )}

          <SearchGrid
            templateColumns="1fr 1fr 0.7fr 1fr 1.2fr 1fr 1fr 1fr 85px"
            pos={"relative"}
            toolbar={<ApiKeysTableToolbar />}
          >
            <GridHeaders />

            {isFetching ? (
              <Flex py={50} gridColumn={"span 9"}>
                <SharedSpinner />
              </Flex>
            ) : (
              externalApiKeys.map((externalApiKey) => {
                return (
                  <Box key={externalApiKey.id} role={"row"} display={"contents"}>
                    <SearchGridItem fontWeight={700}>{externalApiKey.name}</SearchGridItem>
                    <SearchGridItem>{externalApiKey.connectingApplication}</SearchGridItem>
                    <SearchGridItem>{externalApiKey.apiVersion.toUpperCase()}</SearchGridItem>
                    <SearchGridItem>
                      <ExternalApiKeyStatusTag status={externalApiKey.status} />
                    </SearchGridItem>
                    <SearchGridItem>
                      {externalApiKey.statusScope
                        ? t(`sandbox.scopeLabels.${externalApiKey.statusScope}`)
                        : t("sandbox.live")}
                    </SearchGridItem>
                    <SearchGridItem>{format(externalApiKey.createdAt, datefnsTableDateFormat)}</SearchGridItem>
                    <SearchGridItem>
                      {externalApiKey.expiredAt && format(externalApiKey.expiredAt, datefnsTableDateFormat)}
                    </SearchGridItem>
                    <SearchGridItem>
                      {externalApiKey.revokedAt && format(externalApiKey.revokedAt, datefnsTableDateFormat)}
                    </SearchGridItem>

                    <SearchGridItem justifyContent={"center"}>
                      <RouterLinkButton
                        variant={"link"}
                        to={`${externalApiKey.id}/manage`}
                        isDisabled={!externalApiEnabled}
                        onClick={disableLinkClick}
                      >
                        {t("ui.manage")}
                      </RouterLinkButton>
                    </SearchGridItem>
                  </Box>
                )
              })
            )}
          </SearchGrid>
        </VStack>
        <CalloutBanner
          type={"info"}
          title={t("externalApiKey.index.apiKeyInfo.title")}
          body={
            <Trans
              i18nKey={"externalApiKey.index.apiKeyInfo.body"}
              components={{
                1: (
                  <Link
                    style={{ marginTop: "0.5rem", marginBottom: "0.5rem" }}
                    href={"/integrations/api_docs"}
                    target={"_blank"}
                    rel="noopener noreferrer"
                  >
                    {t("externalApiKey.index.accessDocs")}
                  </Link>
                ),
              }}
            />
          }
        />
      </Container>
    </>
  )
})
