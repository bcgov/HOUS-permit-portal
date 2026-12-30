import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, Container, Flex, FlexProps, Text } from "@chakra-ui/react"
import { observer } from "mobx-react-lite"
import React from "react"
import { useTranslation } from "react-i18next"
import { matchPath, useLocation } from "react-router-dom"
import type { TTranslationResources } from "../../../i18n/i18n"
import { useMst } from "../../../setup/root"
import { isUUID, toCamelCase } from "../../../utils/utility-functions"
import { RouterLinkButton } from "../../shared/navigation/router-link-button"
import { jurisdictionBreadcrumbs } from "./jurisdiction-paths"

export type TBreadcrumbSegment = { href: string; title: string }

/** Non-final crumbs: wider than the current page label so paths read clearly; ellipsis via inner Text. */
const BREADCRUMB_LINK_MAX_W = "min(520px, 48vw)"
const BREADCRUMB_CURRENT_MAX_W = "300px"

interface ISubNavBar extends FlexProps {
  breadCrumbContainerProps?: FlexProps
  staticBreadCrumbs?: TBreadcrumbSegment[]
}

export const SubNavBar = observer(({ staticBreadCrumbs, breadCrumbContainerProps, ...containerProps }: ISubNavBar) => {
  const location = useLocation()
  const path = location.pathname
  return (
    <Flex
      w="full"
      align="center"
      position="sticky"
      zIndex={9}
      borderBottom="1px solid"
      borderColor="border.light"
      overflow="hidden"
      {...containerProps}
    >
      <Container minW="container.lg" px={8} {...breadCrumbContainerProps}>
        {Array.isArray(staticBreadCrumbs) ? (
          <SiteBreadcrumbs breadcrumbs={staticBreadCrumbs} />
        ) : (
          <DynamicBreadcrumb path={path} />
        )}
      </Container>
    </Flex>
  )
})

interface IDynamicBreadcrumbProps {
  path: string
}

const DynamicBreadcrumb = observer(({ path }: IDynamicBreadcrumbProps) => {
  const { t } = useTranslation()
  const rootStore = useMst()

  const { currentJurisdiction } = rootStore.jurisdictionStore
  const id = matchPath("/jurisdictions/:jurisdictionId/*", path)?.params.jurisdictionId
  const name =
    currentJurisdiction && (currentJurisdiction.id === id || currentJurisdiction.slug === id)
      ? currentJurisdiction.name
      : id
  const label = (segment: string) => {
    const key = /[-_]/.test(segment) ? toCamelCase(segment) : segment
    return t(`site.breadcrumb.${key as keyof TTranslationResources["en"]["translation"]["site"]["breadcrumb"]}`, {
      name,
    })
  }
  const trail = jurisdictionBreadcrumbs(path, rootStore.userStore.currentUser, name, label)
  if (trail) return <SiteBreadcrumbs breadcrumbs={trail} />

  const currentResourceMap: Record<string, string | undefined> = {
    jurisdictions: name,
    "permit-applications": rootStore.permitApplicationStore.currentPermitApplication?.number,
    projects:
      rootStore.permitProjectStore.currentPermitProject?.shortAddress ||
      rootStore.permitProjectStore.currentPermitProject?.number,
    meetings: t("site.breadcrumb.requestProjectMeeting"),
    videos: rootStore.helpVideoStore.currentHelpVideo?.title,
    "release-notes": rootStore.releaseNoteStore.currentReleaseNote?.displayLabel,
  }
  const segments = path.split("/").filter(Boolean)
  const breadcrumbs = segments.map((segment, index) => {
    const href = "/" + segments.slice(0, index + 1).join("/")
    const previous = segments[index - 1]
    const title =
      isUUID(segment) || ["jurisdictions", "videos"].includes(previous)
        ? currentResourceMap[previous] || segment
        : label(segment)
    return { href, title }
  })
  return <SiteBreadcrumbs breadcrumbs={breadcrumbs} />
})

interface ISiteBreadcrumbProps {
  breadcrumbs: TBreadcrumbSegment[]
}

const SiteBreadcrumbs = observer(function SiteBreadcrumb({ breadcrumbs }: ISiteBreadcrumbProps) {
  const { t } = useTranslation()
  return (
    <Breadcrumb spacing={2} separator="/">
      <BreadcrumbItem minW={0}>
        <BreadcrumbLink
          as={RouterLinkButton}
          to="/"
          textTransform="capitalize"
          variant="link"
          justifyContent="flex-start"
          textAlign="left"
        >
          {t("site.home")}
        </BreadcrumbLink>
      </BreadcrumbItem>

      {breadcrumbs.map((breadcrumb, index) => {
        const finalSegment = index == breadcrumbs.length - 1
        return (
          <BreadcrumbItem key={index} maxW={"600px"} minW={0} flexShrink={1} overflow="hidden">
            {finalSegment ? (
              <Text fontWeight="bold" isTruncated w="100%">
                {breadcrumb.title}
              </Text>
            ) : (
              <BreadcrumbLink
                as={RouterLinkButton}
                to={breadcrumb.href}
                variant="link"
                justifyContent="flex-start"
                textAlign="left"
                minW={0}
                maxW="100%"
                w="100%"
                overflow="hidden"
              >
                <Text as="span" display="block" w="100%" isTruncated>
                  {breadcrumb.title}
                </Text>
              </BreadcrumbLink>
            )}
          </BreadcrumbItem>
        )
      })}
    </Breadcrumb>
  )
})
