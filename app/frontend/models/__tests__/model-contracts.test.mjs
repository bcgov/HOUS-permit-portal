import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, test } from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"
import { build } from "vite"

// Exercise the real composed models, including their circular references.
const models = {
  RootStoreModel: "../stores/root-store.ts",
  JurisdictionStoreModel: "../stores/jurisdiction-store.ts",
  PermitApplicationStoreModel: "../stores/permit-application-store.ts",
  SiteConfigurationStoreModel: "../stores/site-configuration-store.ts",
  Part3StepCodeModel: "part-3-step-code.ts",
  Part9StepCodeModel: "part-9-step-code.ts",
  TemplateVersionModel: "template-version.ts",
}
const result = await build({
  configFile: false,
  logLevel: "silent",
  plugins: [
    {
      name: "model-contract-test-entry",
      resolveId(id) {
        if (id.endsWith("virtual:model-contracts")) return id
      },
      load(id) {
        if (!id.endsWith("virtual:model-contracts")) return
        return Object.entries(models)
          .map(
            ([name, file]) =>
              `export { ${name} } from ${JSON.stringify(fileURLToPath(new URL(`../${file}`, import.meta.url)))}`
          )
          .join("\n")
      },
    },
  ],
  build: { write: false, minify: false, lib: { entry: "virtual:model-contracts", formats: ["es"] } },
})
const chunk = (Array.isArray(result) ? result[0] : result).output.find(
  (output) => output.type === "chunk" && output.isEntry
)
const buildDir = mkdtempSync(join(tmpdir(), "bph-model-contracts-"))
after(() => rmSync(buildDir, { recursive: true, force: true }))
const modulePath = join(buildDir, "models.mjs")
writeFileSync(modulePath, chunk.code)
const {
  JurisdictionStoreModel,
  PermitApplicationStoreModel,
  Part3StepCodeModel,
  Part9StepCodeModel,
  SiteConfigurationStoreModel,
  TemplateVersionModel,
} = await import(pathToFileURL(modulePath).href)

test("a late jurisdiction refresh cannot overwrite a newer selection's details", async () => {
  const a = { id: "a", qualifiedName: "A", sandboxes: [] }
  const b = { id: "b", qualifiedName: "B", sandboxes: [] }
  const pending = Promise.withResolvers()
  const api = {
    fetchJurisdiction: (id) =>
      id === a.id ? pending.promise : Promise.resolve({ ok: true, data: { data: { ...b, officeAddress: "New" } } }),
    updateJurisdiction: async () => ({ ok: false }),
  }
  const store = JurisdictionStoreModel.create({ jurisdictionMap: { a, b }, currentJurisdiction: "a" }, { api })
  const controller = new AbortController()
  const first = store.fetchJurisdiction("a", { refresh: true, signal: controller.signal })
  controller.abort()
  await store.fetchJurisdiction("b", { refresh: true })
  pending.resolve({ ok: true, data: { data: { ...a, officeAddress: "Stale" } } })
  await first
  assert.equal(store.currentJurisdiction.id, "a")
  assert.equal(store.jurisdictionMap.get("a").officeAddress, null)
  const selected = store.jurisdictionMap.get("b")
  assert.equal(selected.officeAddress, "New")
  assert.equal(await selected.update({ officeAddress: "Unsaved" }), false)
  assert.equal(selected.officeAddress, "New")
})

test("an application grant enables submission without showing block access controls", () => {
  const panel = { type: "panel", id: "182623b1-99d4-41d5-b647-772f67864653", components: [] }
  const application = {
    id: "application",
    number: "001",
    status: "new_draft",
    createdAt: 0,
    updatedAt: 0,
    formJson: { components: [{ components: [panel] }] },
    currentUserAccess: {
      level: "limited",
      editApplication: true,
      submitApplication: true,
      manageApplicationAccess: false,
    },
  }
  const user = { id: "member" }
  const store = PermitApplicationStoreModel.volatile(() => ({ userStore: { currentUser: user } })).create({
    permitApplicationMap: { application },
  })
  const draft = store.getPermitApplicationById(application.id)
  const editAccessLink = () => draft.editFormattedFormJson.components[0].components[0].editAccess

  assert.equal(draft.canUserSubmit(user), true)
  assert.equal(editAccessLink(), undefined)

  draft.__mergeUpdate({
    currentUserAccess: { ...application.currentUserAccess, level: "expanded", manageApplicationAccess: true },
  })
  assert.equal(editAccessLink(), true)
})

for (const [description, invalidResponse] of [
  ["a failed response with a null body", { ok: false, data: null }],
  ["a successful response missing the configuration", { ok: true, data: {} }],
]) {
  test(`fetchSiteConfiguration returns false for ${description} and preserves existing settings`, async () => {
    let response = { ok: true, data: { data: { sitewideMessage: "Existing message" } } }
    const store = SiteConfigurationStoreModel.create({}, { api: { fetchSiteConfiguration: async () => response } })
    // Let the store's automatic startup fetch apply the initial settings.
    await new Promise(setImmediate)
    assert.equal(store.configurationLoaded, true)

    response = invalidResponse
    assert.equal(await store.fetchSiteConfiguration(), false)
    assert.equal(store.configurationLoaded, false)
    assert.equal(store.sitewideMessage, "Existing message")
  })
}

for (const [model, type, updateMethod] of [
  [Part3StepCodeModel, "Part3StepCode", "updatePart3Checklist"],
  [Part9StepCodeModel, "Part9StepCode", "updatePart9Checklist"],
]) {
  test(`${type} selects the current checklist and derives stage completion`, () => {
    const stepCode = model.create({
      id: "step-code",
      type,
      currentStage: "pre_construction",
      checklists: [
        { id: "pre", stage: "pre_construction", status: "complete" },
        { id: "built", stage: "as_built", status: "draft" },
      ],
    })
    assert.equal(stepCode.currentChecklist.id, "pre")
    assert.equal(stepCode.checklistForPdf.id, "pre")
    assert.equal(stepCode.isComplete, true)
    stepCode.setCurrentStage("as_built")
    assert.equal(stepCode.checklistForPdf.id, "built")
    assert.equal(stepCode.isComplete, false)
  })

  test(`${type} saving a section makes its existing report stale`, async () => {
    const calls = []
    const snapshot = {
      id: "checklist",
      stage: "pre_construction",
      status: "draft",
      sectionCompletionStatus: { completedBy: { complete: false, relevant: true } },
      reportDocument: { id: "report", stale: false },
    }
    const stepCode = model.create(
      {
        id: "step-code",
        type,
        checklists: [snapshot],
      },
      {
        api: {
          [updateMethod]: async (...args) => {
            calls.push(args)
            return { ok: true, data: { data: { ...snapshot, ...args[1] } } }
          },
        },
      }
    )
    const checklist = stepCode.currentChecklist
    assert.equal(await checklist.completeSection("completedBy"), true)
    assert.equal(checklist.sectionCompletionStatus.completedBy.complete, true)
    assert.equal(checklist.reportDocument.stale, true)
    assert.equal(calls.length, 1)
    assert.equal(calls[0][0], "checklist")
  })
}

test("integration mappings resolve their template version and filter requirements", () => {
  const version = TemplateVersionModel.create({
    id: "version",
    requirementTemplateId: "template",
    status: "published",
    label: "Test version",
    versionDate: 0,
    createdAt: 0,
    updatedAt: 0,
    integrationMappingByJurisdiction: {
      jurisdiction: {
        id: "mapping",
        templateVersionId: "version",
        jurisdictionId: "jurisdiction",
        requirementsMapping: {
          BLOCK: {
            id: "block",
            requirements: {
              answer: { local_system_mapping: "external_answer" },
            },
          },
        },
      },
    },
  })
  const mapping = version.getIntegrationMapping("jurisdiction")
  assert.equal(mapping.templateVersion, version)
  assert.equal(mapping.tableRequirementsMapping.length, 1)
  mapping.setQuery("external_answer")
  assert.equal(mapping.tableRequirementsMapping.length, 1)
  mapping.setShowOnlyUnmapped(true)
  const block = mapping.tableRequirementsMapping[0]
  assert.deepEqual(block.getTableRequirementsJson([{ requirementCode: "answer" }]), [])
  mapping.setQuery("no-matching-field")
  assert.equal(mapping.tableRequirementsMapping.length, 0)
})
