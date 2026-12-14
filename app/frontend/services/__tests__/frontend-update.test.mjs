import assert from "node:assert/strict"
import { test } from "node:test"
import { frontendUpdateCheck, listenForFrontendUpdates } from "../frontend-update.ts"

function documentWithEntry(entry) {
  return { querySelectorAll: () => [{ getAttribute: () => entry }] }
}

test("a module served as HTML prompts for a reload only when the application entry changed", async (t) => {
  const currentEntry = "/vite/assets/application-old.js"
  let latestEntry = currentEntry
  globalThis.window = Object.assign(new EventTarget(), {
    location: { origin: "https://example.test" },
    setTimeout,
    clearTimeout,
  })
  globalThis.document = documentWithEntry(currentEntry)
  globalThis.DOMParser = class {
    parseFromString() {
      return documentWithEntry(latestEntry)
    }
  }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
    delete globalThis.DOMParser
  })
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("<html></html>", { headers: { "Content-Type": "text/html" } })
  )
  listenForFrontendUpdates()

  function checkModuleError() {
    const payload = new TypeError(
      "'text/html' is not a valid JavaScript MIME type for module script 'https://example.test/vite/assets/screen-old.js'."
    )
    window.dispatchEvent(Object.assign(new Event("vite:preloadError"), { payload }))
    return frontendUpdateCheck(payload)
  }

  assert.equal(await checkModuleError(), false)
  latestEntry = "/vite/assets/application-new.js"
  assert.equal(await checkModuleError(), true)
})
