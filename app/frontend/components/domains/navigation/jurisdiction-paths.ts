import { generatePath, matchPath } from "react-router-dom"
import type { IUser } from "../../../models/user"

const base = "/jurisdictions/:jurisdictionId"
export const jurisdictionPaths = {
  configuration: "/configuration",
  edit: "/configuration/about",
  legacyConfiguration: `${base}/configuration-management`,
  about: `${base}/about`,
  preview: `${base}/about/preview`,
  adminEdit: `${base}/about/edit`,
} as const

const legacyMoves = [
  [`${base}/submission-inbox/*`, "/submission-inbox"],
  [`${base}/meetings/*`, "/meetings"],
  [`${base}/configuration-management/*`, "/configuration"],
  [`${base}/users/*`, "/configuration/users"],
  [`${base}/api-settings/*`, "/configuration/api-settings"],
] as const

// Staff work follows the selected jurisdiction, so these URLs carry no jurisdiction id.
export function activeStaffPath(path: string) {
  return (
    path === "/configuration" ||
    path.startsWith("/configuration/") ||
    path === "/submission-inbox" ||
    path.startsWith("/submission-inbox/") ||
    path === "/meetings" ||
    path.startsWith("/meetings/")
  )
}

// Only these explicit destinations belong to the staff configuration workflow.
export function configurationTarget(path: string) {
  return (
    matchPath(`${jurisdictionPaths.legacyConfiguration}/*`, path) ??
    matchPath(`${base}/users/*`, path) ??
    matchPath(`${base}/api-settings/*`, path) ??
    matchPath(`${base}/submission-inbox/*`, path) ??
    matchPath(`${base}/meetings/*`, path)
  )
}

export function staffDestination(path: string) {
  for (const [pattern, prefix] of legacyMoves) {
    const match = matchPath(pattern, path)
    const rest = match?.params["*"]
    if (!match) continue
    if (prefix === "/configuration/api-settings" && rest?.startsWith("api-mappings")) return `/api-settings/${rest}`
    if (prefix === "/configuration" && !rest) return "/configuration"
    return rest ? `${prefix}/${rest}` : prefix
  }
}

export function canPreviewJurisdiction(user: IUser | null, id: string) {
  return Boolean(
    user?.isSuperAdmin || user?.isReviewStaff || (user?.isTechnicalSupport && user.jurisdiction?.id === id)
  )
}

export function configurationAccess(path: string, user: IUser) {
  const target = configurationTarget(path)
  if (user.isSuperAdmin || (!target && !activeStaffPath(path))) return "unscoped"
  if (!user.jurisdiction) return "missing"
  if (!target) return "active"

  const id = target.params.jurisdictionId
  const member = user.jurisdictions.find((j) => j.id === id || j.slug === id)
  if (!member) return "denied"
  if (member.id === user.jurisdiction.id) return "active"
  return user.isRegionalReviewManager ? member : "denied"
}

export function legacyDestination(
  configuration: boolean,
  jurisdictionId: string,
  { search, hash }: { search: string; hash: string }
) {
  const pathname = configuration
    ? jurisdictionPaths.configuration
    : generatePath(jurisdictionPaths.about, { jurisdictionId })
  return { pathname, search, hash }
}

export function jurisdictionBreadcrumbs(
  path: string,
  user: Pick<IUser, "isManager" | "isTechnicalSupport" | "isSuperAdmin"> | null,
  name: string,
  label: (key: string) => string
) {
  const staff = staffBreadcrumbs(path, user, label)
  if (staff) return staff

  const { about, preview, adminEdit } = jurisdictionPaths
  const directory = { href: "/jurisdictions", title: label("jurisdictions") }
  const current = (title: string) => ({ href: path, title })
  if (matchPath(about, path)) return [directory, current(name)]
  if (matchPath(adminEdit, path)) return [directory, current(label("editNamedJurisdictionAboutPage"))]
  if (matchPath(preview, path)) return [directory, current(label("previewJurisdictionAboutPage"))]

  const target = configurationTarget(path)
  if (!target) return
  const crumbs = user?.isSuperAdmin
    ? [directory]
    : user?.isManager || user?.isTechnicalSupport
      ? [staffSettings(label)]
      : []
  const segments = path.split("/").filter(Boolean)
  for (let i = 2; i < segments.length; i++) {
    const segment = segments[i]
    if (segment === "configuration-management") continue
    if (segments[2] === "api-settings" && i === 3 && segments[4] === "manage") continue
    if (segment === "feature-access" && !user?.isManager) continue
    crumbs.push({ href: "/" + segments.slice(0, i + 1).join("/"), title: label(segment) })
  }
  return crumbs
}

function staffSettings(label: (key: string) => string) {
  return { href: jurisdictionPaths.configuration, title: label("configurationManagement") }
}

function staffBreadcrumbs(
  path: string,
  user: Pick<IUser, "isManager" | "isTechnicalSupport" | "isSuperAdmin"> | null,
  label: (key: string) => string
) {
  if (path === "/submission-inbox" || path.startsWith("/submission-inbox/")) {
    return [{ href: "/submission-inbox", title: label("submissionInbox") }]
  }
  if (path === "/meetings" || path.startsWith("/meetings/")) {
    return [{ href: "/meetings", title: label("meetings") }]
  }
  if (path !== "/configuration" && !path.startsWith("/configuration/")) return

  const settings = staffSettings(label)
  if (path === "/configuration") return [settings]
  if (path === "/configuration/about") return [settings, { href: path, title: label("editJurisdictionAboutPage") }]

  const segments = path.split("/").filter(Boolean)
  const crumbs = [settings]
  for (let i = 1; i < segments.length; i++) {
    const segment = segments[i]
    if (segment === "feature-access" && !user?.isManager) continue
    if (segments[1] === "api-settings" && i === 2 && segments[3] === "manage") continue
    crumbs.push({ href: "/" + segments.slice(0, i + 1).join("/"), title: label(segment) })
  }
  return crumbs
}
