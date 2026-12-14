import { cast, flow, Instance, types } from "mobx-state-tree"
import { createSearchModel } from "../lib/create-search-model"
import { withEnvironment } from "../lib/with-environment"
import { withRootStore } from "../lib/with-root-store"
import { EProjectAccess, EProjectContactDesignation, EProjectMembershipSortFields } from "../types/enums"
import { IAcceptedProjectInvitation, IProjectInvitation, IProjectMembership, TSearchParams } from "../types/types"
import { setQueryParam } from "../utils/utility-functions"

const isProjectAccess = (value: string): value is EProjectAccess =>
  (Object.values(EProjectAccess) as string[]).includes(value)

interface IProjectPeopleFilters {
  access?: EProjectAccess[]
  roleTags?: string[]
}

export const ProjectPeopleStoreModel = types
  .compose(
    types.model("ProjectPeopleStore", {
      tablePeople: types.array(types.frozen<IProjectMembership>()),
      currentUserMembership: types.maybeNull(types.frozen<IProjectMembership>()),
      accessFilter: types.optional(types.array(types.enumeration(Object.values(EProjectAccess))), []),
      roleFilter: types.optional(types.array(types.string), []),
      roleTags: types.optional(types.array(types.string), []),
      primaryContactName: types.maybeNull(types.string),
      alternateContactNames: types.optional(types.array(types.string), []),
    }),
    createSearchModel<EProjectMembershipSortFields>("searchProjectPeople", "setProjectPeopleFilters")
  )
  .extend(withEnvironment())
  .extend(withRootStore())
  .actions((self) => ({
    setAccessFilter(access: string[]) {
      const values = access.filter(isProjectAccess)
      setQueryParam("access", values)
      self.accessFilter = cast(values)
    },
    setRoleFilter(role: string[]) {
      setQueryParam("role", role)
      self.roleFilter = cast(role)
    },
    setProjectPeopleFilters(queryParams: URLSearchParams) {
      const access = queryParams.get("access")
      const role = queryParams.get("role")
      self.accessFilter = cast(access ? access.split(",").filter(isProjectAccess) : [])
      self.roleFilter = cast(role ? role.split(",").filter(Boolean) : [])
    },
  }))
  .actions((self) => ({
    searchProjectPeople: flow(function* (opts?: { reset?: boolean; page?: number; countPerPage?: number }) {
      if (opts?.reset) {
        self.resetPages()
      }

      const permitProjectId = self.rootStore.permitProjectStore.currentPermitProject?.id
      if (!permitProjectId) return false

      if (self.currentUserMembership?.permitProjectId !== permitProjectId) {
        self.currentUserMembership = null
      }

      const searchParams: TSearchParams<EProjectMembershipSortFields, IProjectPeopleFilters> = {
        query: self.query,
        sort: self.sort,
        page: opts?.page ?? self.currentPage,
        perPage: opts?.countPerPage ?? self.countPerPage,
        filters: {
          access: self.accessFilter.slice(),
          roleTags: self.roleFilter.slice(),
        },
      }

      const response = yield self.environment.api.fetchPermitProjectMemberships(permitProjectId, searchParams)
      if (response.ok) {
        self.tablePeople = cast(response.data?.data ?? [])
        self.currentUserMembership = response.data?.meta?.currentUserMembership ?? null
        self.roleTags = cast(response.data?.meta?.roleTags ?? [])
        self.primaryContactName = response.data?.meta?.primaryContactName ?? null
        self.alternateContactNames = cast(response.data?.meta?.alternateContactNames ?? [])
        self.setPageFields(response.data.meta, opts)
      }
      return response.ok
    }),
    createProjectPerson: flow(function* (params: {
      firstName: string
      lastName: string
      email: string
      roleTags?: string[]
      access?: EProjectAccess
      allowInvite?: boolean
      contactDesignation?: EProjectContactDesignation
    }) {
      const permitProjectId = self.rootStore.permitProjectStore.currentPermitProject?.id
      if (!permitProjectId) return null

      const response = yield self.environment.api.createPermitProjectMembership(permitProjectId, params)
      if (!response.ok || !response.data?.data) return null

      const created: IProjectMembership = response.data.data
      yield self.search()
      return created
    }),
    reinviteProjectPerson: flow(function* (membershipId: string) {
      const permitProjectId = self.rootStore.permitProjectStore.currentPermitProject?.id
      if (!permitProjectId) return null

      const response = yield self.environment.api.reinvitePermitProjectMembership(permitProjectId, membershipId)
      if (!response.ok || !response.data?.data) return null

      const updated: IProjectMembership = response.data.data
      yield self.search()
      return updated
    }),
    updateProjectPerson: flow(function* (
      membershipId: string,
      params: {
        roleTags?: string[]
        contactDesignation?: EProjectContactDesignation
        access?: EProjectAccess
        allowInvite?: boolean
      }
    ) {
      const permitProjectId = self.rootStore.permitProjectStore.currentPermitProject?.id
      if (!permitProjectId) return null

      const response = yield self.environment.api.updatePermitProjectMembership(permitProjectId, membershipId, params)
      if (!response.ok || !response.data?.data) return null

      const updated: IProjectMembership = response.data.data
      yield self.search()
      if (self.tablePeople.some((person) => person.id === updated.id)) {
        self.tablePeople = cast(self.tablePeople.map((person) => (person.id === updated.id ? updated : person)))
      }
      if (self.currentUserMembership?.id === updated.id) self.currentUserMembership = updated
      return updated
    }),
    destroyProjectPerson: flow(function* (membershipId: string) {
      const permitProjectId = self.rootStore.permitProjectStore.currentPermitProject?.id
      if (!permitProjectId) return false

      const response = yield self.environment.api.destroyPermitProjectMembership(permitProjectId, membershipId)
      if (!response.ok) return false

      const currentUserId = self.rootStore.userStore.currentUser?.id
      const known =
        self.tablePeople.find((person) => person.id === membershipId) ??
        (self.currentUserMembership?.id === membershipId ? self.currentUserMembership : null)
      const leftProject = Boolean(known?.userId && known.userId === currentUserId)
      // The people list is project show?, which this user no longer passes.
      if (leftProject) return true

      yield self.search()
      self.tablePeople = cast(self.tablePeople.filter((person) => person.id !== membershipId))
      return true
    }),
    fetchProjectInvitation: flow(function* (token: string) {
      const response = yield self.environment.api.fetchProjectInvitation(token)
      if (!response.ok || !response.data?.data) return null

      return response.data.data as IProjectInvitation
    }),
    acceptProjectInvitation: flow(function* (token: string) {
      const response = yield self.environment.api.acceptProjectInvitation(token)
      if (!response.ok || !response.data?.data) return null

      return response.data.data as IAcceptedProjectInvitation
    }),
    shareProjectContactDetails: flow(function* (
      membershipId: string,
      params: {
        projectContactEmail?: string
        projectContactPhone?: string
        useProfileContact?: boolean
      },
      permitProjectId?: string
    ) {
      const projectId = permitProjectId ?? self.rootStore.permitProjectStore.currentPermitProject?.id
      if (!projectId) return null

      const response = yield self.environment.api.shareProjectContactDetails(projectId, membershipId, params)
      if (!response.ok || !response.data?.data) return null

      const updated: IProjectMembership = response.data.data
      if (self.tablePeople.some((person) => person.id === updated.id)) {
        self.tablePeople = cast(self.tablePeople.map((person) => (person.id === updated.id ? updated : person)))
      }
      if (self.currentUserMembership?.id === updated.id) self.currentUserMembership = updated
      return updated
    }),
    declineProjectInvitation: flow(function* (token: string) {
      const response = yield self.environment.api.declineProjectInvitation(token)
      if (!response.ok || !response.data?.data) return null

      return response.data.data as { projectTitle: string }
    }),
    resetFilters() {
      self.setQuery("")
      self.setAccessFilter([])
      self.setRoleFilter([])
      self.search()
    },
  }))

export interface IProjectPeopleStore extends Instance<typeof ProjectPeopleStoreModel> {}
