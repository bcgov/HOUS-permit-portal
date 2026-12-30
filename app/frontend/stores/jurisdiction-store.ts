import { t } from "i18next"
import { Instance, cast, flow, toGenerator, types } from "mobx-state-tree"
import * as R from "ramda"
import { TCreateJurisdictionFormData } from "../components/domains/jurisdictions/new-jurisdiction-screen"
import { createSearchModel } from "../lib/create-search-model"
import { withEnvironment } from "../lib/with-environment"
import { withMerge } from "../lib/with-merge"
import { withRootStore } from "../lib/with-root-store"
import { IJurisdiction, JurisdictionModel } from "../models/jurisdiction"
import { EJurisdictionSocketEventTypes, EJurisdictionSortFields } from "../types/enums"
import { IJurisdictionFilters, IUserPushPayload } from "../types/types"
import { isUUID, setQueryParam, toCamelCase } from "../utils/utility-functions"

export const JurisdictionStoreModel = types
  .compose(
    types.model("JurisdictionStore").props({
      jurisdictionMap: types.map(JurisdictionModel),
      tableJurisdictions: types.array(types.safeReference(JurisdictionModel)),
      currentJurisdiction: types.maybeNull(types.maybe(types.reference(JurisdictionModel))),
      inboxEnabledFilter: types.maybeNull(types.string),
    }),
    createSearchModel<EJurisdictionSortFields>("searchJurisdictions", "setJurisdictionFilters")
  )
  .extend(withEnvironment())
  .extend(withRootStore())
  .extend(withMerge())
  .views((self) => ({
    getSortColumnHeader(field: EJurisdictionSortFields) {
      //@ts-ignore
      return t(`jurisdiction.fields.${toCamelCase(field)}`)
    },
    // View to get a Jurisdiction by id or slug
    getJurisdictionById(id: string) {
      if (!isUUID(id)) {
        Array.from(self.jurisdictionMap.values()).find((j) => j.slug == id)
      }

      return self.jurisdictionMap.get(id)
    },
    // View to get all jurisdictions as an array
    get jurisdictions() {
      return Array.from(self.jurisdictionMap.values())
    },
    get regionalDistrictLocalityType() {
      return "regional district"
    },
  }))
  .actions((self) => ({
    __beforeMergeUpdate(jurisdiction) {
      if (!R.isEmpty(jurisdiction.sandboxes)) {
        self.rootStore.sandboxStore.mergeUpdateAll(jurisdiction.sandboxes, "sandboxMap")
      }
      return "sandboxes" in jurisdiction
        ? R.mergeRight(jurisdiction, {
            sandboxes: jurisdiction.sandboxes?.map((sandbox) => sandbox.id),
          })
        : jurisdiction
    },
    // Action to add a new Jurisdiction
    addJurisdiction(jurisdiction: IJurisdiction) {
      self.mergeUpdate(jurisdiction, "jurisdictionMap")
    },
    // Action to remove a Jurisdiction
    removeJurisdiction(id: string) {
      self.jurisdictionMap.delete(id)
    },
    createJurisdiction: flow(function* (formData: TCreateJurisdictionFormData) {
      const { ok, data: response } = yield* toGenerator(self.environment.api.createJurisdiction(formData))

      if (ok) {
        self.mergeUpdate(response.data, "jurisdictionMap")
        return response.data
      }
    }),
    searchJurisdictions: flow(function* (
      opts?: { reset?: boolean; page?: number; countPerPage?: number },
      inboxEnabled?: boolean
    ) {
      if (opts?.reset) {
        self.resetPages()
      }

      const response = yield* toGenerator(
        self.environment.api.searchJurisdictions({
          query: self.query,
          sort: self.sort,
          page: opts?.page ?? self.currentPage,
          perPage: opts?.countPerPage ?? self.countPerPage,
          filters: {
            inboxEnabled,
          },
        })
      )
      if (response.ok) {
        self.mergeUpdateAll(response.data.data, "jurisdictionMap")
        self.tableJurisdictions = cast(response.data.data.map((jurisdiction) => jurisdiction.id))
        self.setPageFields(response.data.meta, opts)
      }
      return response.ok
    }),
    setJurisdictionFilters(queryParams) {
      const inboxEnabledFilter = queryParams.get("inboxEnabled")

      if (inboxEnabledFilter) {
        self.inboxEnabledFilter = inboxEnabledFilter
      }
    },
    fetchJurisdiction: flow(function* (id: string, options: { refresh?: boolean; signal?: AbortSignal } = {}) {
      let jurisdiction = options.refresh ? undefined : self.getJurisdictionById(id)
      if (!jurisdiction) {
        const { ok, data: response } = yield self.environment.api.fetchJurisdiction(id)
        if (!options.signal?.aborted && ok && response?.data) {
          jurisdiction = response.data
          self.mergeUpdate(response.data, "jurisdictionMap")
        }
      }
      return jurisdiction
    }),
    fetchLocalityTypeOptions: flow(function* () {
      // Jurisdiction not found in the map, fetch from API
      const { ok, data: response } = yield self.environment.api.fetchLocalityTypeOptions()
      return response.data
    }),
    fetchJurisdictionOptions: flow(function* (filters: IJurisdictionFilters) {
      // Jurisdiction not found in the map, fetch from API
      const { ok, data: response } = yield self.environment.api.fetchJurisdictionOptions(filters)
      return response.data
    }),
    setCurrentJurisdiction(jurisdictionId) {
      self.currentJurisdiction = jurisdictionId
    },
    resetCurrentJurisdiction() {
      self.currentJurisdiction = null
    },
    setCurrentJurisdictionBySlug(slug) {
      const j = self.jurisdictions.find((j) => j.slug == slug)
      self.currentJurisdiction = j?.id
      return j?.id
    },
  }))
  .actions((self) => ({
    searchEnabledJurisdictions: flow(function* (countPerPage: number = 10) {
      const result = self.searchJurisdictions({ reset: true, page: 1, countPerPage }, true)
      setQueryParam("currentPage", null)
      return result
    }),
    processWebsocketChange(payload: IUserPushPayload) {
      const isSubmissionsEvent = payload?.eventType === EJurisdictionSocketEventTypes.unviewedSubmissionsCountUpdated
      const isProjectsEvent = payload?.eventType === EJurisdictionSocketEventTypes.unviewedProjectsCountUpdated

      if (!isSubmissionsEvent && !isProjectsEvent) return

      const { jurisdictionId, sandboxId, unviewedCount } = payload.data as any
      const currentUser = self.rootStore.userStore.currentUser
      const currentJurisdiction = currentUser?.jurisdiction
      const currentSandboxId = self.rootStore.sandboxStore.currentSandboxId

      // Only update if it's for the current jurisdiction and sandbox matches
      if (
        currentJurisdiction?.id !== jurisdictionId ||
        sandboxId !== currentSandboxId ||
        typeof unviewedCount !== "number"
      ) {
        return
      }

      if (isSubmissionsEvent) {
        currentJurisdiction.setUnviewedSubmissionsCount(unviewedCount)
      } else {
        currentJurisdiction.setUnviewedProjectsCount(unviewedCount)
      }
    },
  }))

export interface IJurisdictionStore extends Instance<typeof JurisdictionStoreModel> {}
