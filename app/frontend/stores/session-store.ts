import { flow, Instance, types } from "mobx-state-tree"
import { withEnvironment } from "../lib/with-environment"
import { withRootStore } from "../lib/with-root-store"
import { captureMatomoLoginFailReason } from "../utils/matomo"
import { isSafeAppPath } from "../utils/utility-functions"

export const SessionStoreModel = types
  .model("SessionStoreModel")
  .props({
    loggedIn: types.optional(types.boolean, false),
    tokenExpired: types.optional(types.boolean, false),
    isValidating: types.optional(types.boolean, true),
    isLoggingOut: types.optional(types.boolean, false),
    afterLoginPath: types.maybeNull(types.string),
  })
  .extend(withEnvironment())
  .extend(withRootStore())
  .views((self) => ({}))
  .actions((self) => ({
    setAfterLoginPath(path: string | null) {
      // Drop attacker-crafted / persisted paths that RR 6 can open-redirect or XSS with
      self.afterLoginPath = path !== null && isSafeAppPath(path) ? path : null
    },
  }))
  .actions((self) => ({
    resetAuth: flow(function* () {
      self.loggedIn = false
      self.tokenExpired = false
      self.setAfterLoginPath(null)
      self.rootStore.sandboxStore.clearSandboxId()
      self.rootStore.userStore.unsetCurrentUser()
      self.rootStore.disconnectUserChannel()
    }),
    consumeLoginReason(query: { loginReason?: unknown }): boolean {
      if (!("loginReason" in query)) return false
      captureMatomoLoginFailReason(query.loginReason)
      delete query.loginReason
      return true
    },
  }))
  .actions((self) => ({
    handleLogin: flow(function* (response, opts = { redirectToRoot: false }) {
      if (response.ok) {
        const user = response.data.data
        self.loggedIn = true
        self.rootStore.userStore.setCurrentUser(user)
        // Resolve the user's saved jurisdiction and sandbox before mounting routes.
        yield self.rootStore.loadLocalPersistedData()
        // connect websocket
        self.rootStore.subscribeToUserChannel()

        if (opts.redirectToRoot) window.location.replace("/")

        return true
      }
      // if the response is not OK, reset the auth as if we logged out
      // The sandbox ID should be cleared even if the user did not log
      // out explicitly (ie their token expired)
      self.resetAuth()
      return false
    }),
  }))
  .actions((self) => ({
    validateToken: flow(function* () {
      self.isValidating = true
      const response: any = yield self.environment.api.validateToken() // now try to validate this with the server
      yield self.handleLogin(response)
      self.isValidating = false
    }),
    logout: flow(function* () {
      self.isLoggingOut = true

      const response: any = yield self.environment.api.logout()

      // logout of siteminder / keycloak as well
      if (response.ok) {
        self.resetAuth()
        window.location.href = response.data.logoutUrl
      }
    }),
    setTokenExpired(isExpired: boolean) {
      self.tokenExpired = isExpired
    },
  }))

export interface ISessionStore extends Instance<typeof SessionStoreModel> {}
