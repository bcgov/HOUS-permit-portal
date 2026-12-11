import { flow, types } from "mobx-state-tree"
import { ESortDirection } from "../types/enums"
import { ISort } from "../types/types"
import { parseBoolean, setQueryParam } from "../utils/utility-functions"

// Page that still contains the first row of currentPage after countPerPage changes.
export function pageForCountChange(
  currentPage: number,
  countPerPage: number,
  nextCountPerPage: number,
  totalCount?: number | null
) {
  const firstIndex = (currentPage - 1) * countPerPage
  const page = Math.floor(firstIndex / nextCountPerPage) + 1
  if (totalCount == null) return page
  return Math.min(page, Math.max(1, Math.ceil(totalCount / nextCountPerPage)))
}

interface IFetchOptions {
  reset?: boolean
  page?: number
  countPerPage?: number
}

interface ICreateSearchModelOptions {
  /** When false, search state stays in-memory only (e.g. nested drawers). Default true. */
  syncUrl?: boolean
}

export const createSearchModel = <TSortField, TFetchOptions extends IFetchOptions = IFetchOptions>(
  fetchDataActionName: string,
  setFiltersName?: string,
  { syncUrl = true }: ICreateSearchModelOptions = {}
) => {
  const syncParam = (key: string, value: string | string[] | undefined) => {
    if (syncUrl) setQueryParam(key, value as string | string[])
  }

  const model = types
    .model()
    .props({
      query: types.maybeNull(types.string),
      sort: types.maybeNull(types.frozen<ISort<TSortField>>()),
      currentPage: types.optional(types.number, 1),
      showArchived: types.maybeNull(types.boolean),
      totalPages: types.maybeNull(types.number),
      totalCount: types.maybeNull(types.number),
      countPerPage: types.optional(types.number, 10),
      isSearching: types.optional(types.boolean, false),
    })
    .actions((self) => ({
      resetPages() {
        self.currentPage = 1
        self.totalPages = null
        self.totalCount = null
        syncParam("currentPage", "1")
      },
      setPageFields(metadata, opts?: { page?: number; countPerPage?: number }) {
        self.currentPage = opts?.page ?? metadata.currentPage ?? self.currentPage
        self.totalPages = metadata.totalPages ?? self.totalPages
        self.totalCount = metadata.totalCount ?? self.totalCount
        self.countPerPage = opts?.countPerPage ?? metadata.perPage ?? self.countPerPage
      },
      setCountPerPage(countPerPage: number) {
        syncParam("countPerPage", countPerPage.toString())
        self.countPerPage = countPerPage
      },
      setCurrentPage(currentPage: number) {
        syncParam("currentPage", currentPage.toString())
        self.currentPage = currentPage
      },
      setQuery(query: string) {
        syncParam("query", query)
        self.query = !!query?.trim() ? query : null
      },
      setShowArchived(bool) {
        syncParam("showArchived", bool.toString())
        self.showArchived = bool
      },
      fetchData: flow(function* (opts?: TFetchOptions) {
        if (fetchDataActionName in self) {
          self.isSearching = true
          const result = yield self[fetchDataActionName](opts)
          self.isSearching = false
          return result
        }
        throw new Error("fetch action must be implemented in the derived model for search to work")
      }),
      setFilters: (queryParams: URLSearchParams) => {
        if (setFiltersName in self) {
          return self[setFiltersName](queryParams)
        }
      },
    }))
    .actions((self) => ({
      search: flow(function* (opts?: TFetchOptions) {
        return yield self.fetchData({ reset: true, ...opts })
      }),
      applySort(sort: ISort<TSortField>) {
        syncParam("sortDirection", sort.direction)
        syncParam("sortField", sort.field as string)
        self.sort = sort
      },
      clearSort() {
        syncParam("sortField", undefined)
        syncParam("sortDirection", undefined)
        self.sort = null
      },
    }))
    .actions((self) => ({
      toggleSort: flow(function* (sortField: TSortField, opts?: TFetchOptions) {
        // calculate the next sort state based on current sort
        // descending -> ascending -> unsorted
        if (self.sort && self.sort.field == sortField && self.sort.direction == ESortDirection.ascending) {
          // return to unsorted state
          self.clearSort()
        } else {
          // apply the next sort state
          const direction =
            self.sort?.field == sortField && self.sort?.direction == ESortDirection.descending
              ? ESortDirection.ascending
              : ESortDirection.descending
          self.applySort({ field: sortField, direction, ...opts })
        }
        yield self.fetchData(opts)
      }),
      toggleShowArchived: flow(function* () {
        self.setShowArchived(!self.showArchived)
      }),
      handlePageChange: flow(function* (page: number, opts?: TFetchOptions) {
        self.setCurrentPage(page)
        return yield self.fetchData({ page, ...opts })
      }),
      handleCountPerPageChange: flow(function* (countPerPage: number, opts?: TFetchOptions) {
        const page = pageForCountChange(self.currentPage, self.countPerPage, countPerPage, self.totalCount)
        self.setCurrentPage(page)
        self.setCountPerPage(countPerPage)
        return yield self.fetchData({ ...opts, page, countPerPage })
      }),
      resetAll() {
        self.resetPages()
        self.clearSort()
        self.setQuery(null)
      },
      syncWithUrl() {
        const queryParams = new URLSearchParams(location.search)
        const query = queryParams.get("query")
        const currentPage = queryParams.get("currentPage")
        const countPerPage = queryParams.get("countPerPage")
        const showArchived = queryParams.get("showArchived")
        const sortDirection = queryParams.get("sortDirection") as ESortDirection
        const sortField = queryParams.get("sortField")

        self.query = query ? decodeURIComponent(query) : null

        self.currentPage = currentPage ? parseInt(decodeURIComponent(currentPage)) : 1

        self.countPerPage = countPerPage ? parseInt(decodeURIComponent(countPerPage)) : 10
        self.showArchived = showArchived ? parseBoolean(showArchived) : false
        self.sort = sortDirection && sortField ? { direction: sortDirection, field: sortField as TSortField } : null

        self.setFilters(queryParams)
      },
    }))

  return model
}

export interface ISearchable {
  search: (opts?: any) => Promise<any>
}

export interface ISearch {
  query: string | null
  setQuery: (query: string) => void
  search: (opts?: any) => Promise<any>
  showArchived: boolean | null
  setShowArchived: (bool: boolean) => void
  toggleShowArchived: () => Promise<void>
  sort: ISort<any> | null | undefined
  applySort: (sort: ISort<any>) => void
  clearSort: () => void
  toggleSort: (sortField: any, opts?: any) => Promise<any>
  currentPage: number
  setCurrentPage: (page: number) => void
  totalPages: number | null
  totalCount: number | null
  countPerPage: number
  setCountPerPage: (count: number) => void
  handlePageChange: (page: number, opts?: any) => Promise<any>
  handleCountPerPageChange: (count: number, opts?: any) => Promise<any>
  resetAll: () => void
  syncWithUrl: () => void
  isSearching: boolean
  setFilters: (queryParams: URLSearchParams) => void
  fetchData: (opts?: any) => Promise<any>
}
