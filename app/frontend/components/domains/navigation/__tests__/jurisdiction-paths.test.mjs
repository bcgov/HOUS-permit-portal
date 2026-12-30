import assert from "node:assert/strict"
import { test } from "node:test"
import { generatePath } from "react-router-dom"
import {
  canPreviewJurisdiction,
  configurationAccess,
  jurisdictionBreadcrumbs,
  jurisdictionPaths,
  legacyDestination,
  staffDestination,
} from "../jurisdiction-paths.ts"

const a = { id: "7be662cb-e8cf-4238-aa10-c99c18103244", slug: "north-vancouver" }
const b = { id: "bde722bf-52da-4532-965e-16f11b51a738", slug: "victoria" }
const manager = { isManager: true, isReviewStaff: true, jurisdiction: a, jurisdictions: [a] }
const regional = { ...manager, isRegionalReviewManager: true, jurisdictions: [a, b] }
const support = { isTechnicalSupport: true, jurisdiction: a, jurisdictions: [a] }
const admin = { isSuperAdmin: true }
const base = `/jurisdictions/${a.slug}`
const trail = (path, user) => jurisdictionBreadcrumbs(path, user, "North Vancouver", (key) => key)
const parents = (path, user) =>
  trail(path, user)
    .slice(0, -1)
    .map(({ href }) => href)

test("direct loads show task parents, not public jurisdiction or inaccessible links", () => {
  for (const staff of [manager, regional, support]) {
    assert.deepEqual(parents("/configuration", staff), [])
    assert.deepEqual(parents("/configuration/about", staff), ["/configuration"])
    assert.deepEqual(parents("/configuration/users/invite", staff), ["/configuration", "/configuration/users"])
    assert.deepEqual(parents("/configuration/api-settings/key/manage", staff), [
      "/configuration",
      "/configuration/api-settings",
    ])
    assert.deepEqual(parents("/submission-inbox", staff), [])
  }
  const features = "/configuration/feature-access"
  assert.deepEqual(parents(`${features}/project-meetings`, support), ["/configuration"])
  assert.deepEqual(parents(`${features}/project-meetings`, regional), ["/configuration", features])
  assert.deepEqual(parents(`${base}/users`, admin), ["/jurisdictions"])
  assert.deepEqual(parents(`${base}/about/edit`, admin), ["/jurisdictions"])
  assert.equal(trail(`${base}/about`, null).at(-1).title, "North Vancouver")
  assert.equal(trail("/configuration-management", admin), undefined)
})

test("explicit links resolve by membership, never by the last viewed jurisdiction", () => {
  assert.equal(configurationAccess(`/jurisdictions/${b.slug}/about`, regional), "unscoped")
  assert.equal(configurationAccess("/configuration/about", regional), "active")
  assert.equal(configurationAccess("/submission-inbox", regional), "active")
  assert.equal(regional.jurisdiction, a)
  assert.equal(configurationAccess("/configuration", { jurisdictions: [] }), "missing")
  for (const id of [b.slug, b.id]) {
    for (const suffix of [
      "configuration-management",
      "configuration-management/resources",
      "users",
      "api-settings",
      "submission-inbox",
      "submission-inbox/projects/1/overview",
      "meetings",
    ]) {
      const path = `/jurisdictions/${id}/${suffix}`
      assert.equal(configurationAccess(path, regional), b)
      assert.equal(configurationAccess(path, { ...regional, jurisdiction: b }), "active")
      assert.equal(configurationAccess(path, manager), "denied")
    }
  }
  assert.equal(configurationAccess(`${base}/users`, admin), "unscoped")
})

test("old staff links move to the task url and keep the named jurisdiction for super admins", () => {
  assert.equal(staffDestination(`${base}/users/invite`), "/configuration/users/invite")
  assert.equal(staffDestination(`${base}/api-settings/key/manage`), "/configuration/api-settings/key/manage")
  assert.equal(
    staffDestination(`${base}/api-settings/api-mappings/digital-building-permits/1/edit`),
    "/api-settings/api-mappings/digital-building-permits/1/edit"
  )
  assert.equal(
    staffDestination(`${base}/configuration-management/energy-step/part-9`),
    "/configuration/energy-step/part-9"
  )
  assert.equal(
    staffDestination(`${base}/configuration-management/feature-access/submissions-inbox-setup`),
    "/configuration/feature-access/submissions-inbox-setup"
  )
  assert.equal(staffDestination(`${base}/submission-inbox/projects/1/permits`), "/submission-inbox/projects/1/permits")
  assert.equal(staffDestination(`${base}/meetings/1`), "/meetings/1")
  assert.equal(staffDestination(`${base}/about`), undefined)
})

test("old links preserve their query and fragment and do not enter edit mode", () => {
  const location = { search: "?openAddResource=project_meeting_authorization", hash: "#details" }
  assert.deepEqual(legacyDestination(false, a.slug, location), { ...location, pathname: `${base}/about` })
  assert.deepEqual(legacyDestination(true, a.id, location), { ...location, pathname: "/configuration" })
})

test("preview is distinct from public about and the editor", () => {
  const path = (pattern) => generatePath(pattern, { jurisdictionId: a.slug })
  assert.equal(path(jurisdictionPaths.about), `${base}/about`)
  assert.equal(path(jurisdictionPaths.preview), `${base}/about/preview`)
  assert.equal(path(jurisdictionPaths.adminEdit), `${base}/about/edit`)
  assert.equal(jurisdictionPaths.edit, "/configuration/about")
  for (const user of [admin, manager, regional, support, { isReviewStaff: true }]) {
    assert.equal(canPreviewJurisdiction(user, a.id), true)
  }
  for (const user of [null, { isSubmitter: true }, support]) {
    assert.equal(canPreviewJurisdiction(user, b.id), false)
  }
})
