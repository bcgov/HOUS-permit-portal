import { Instance, applySnapshot, flow, getSnapshot, types } from "mobx-state-tree"
import * as R from "ramda"
import { defaultSectionCompletionStatus, navLinks } from "../components/domains/step-code/part-9/sidebar/nav-sections"
import { withEnvironment } from "../lib/with-environment"
import {
  EStepCodeAirtightnessValue,
  EStepCodeBuildingType,
  EStepCodeChecklistStage,
  EStepCodeChecklistStatus,
  EStepCodeCompliancePath,
  EStepCodeEPCTestingTargetType,
  EStepCodeType,
} from "../types/enums"
import {
  DeepPartial,
  IPart9NavLink,
  IPart9SectionCompletionStatus,
  IReportDocument,
  TPart9NavLinkKey,
} from "../types/types"
import { areRelevantSectionsCompleteExcept, canMarkChecklistComplete } from "../utils/can-mark-checklist-complete"
import { renameKeys } from "../utils/utility-functions"
import { StepCodeBuildingCharacteristicsSummaryModel } from "./step-code-building-characteristic-summary"
import { IStepCodeComplianceReport, StepCodeComplianceReportModel } from "./step-code-compliance-report"

type TPart9StepCodeDataEntry = {
  id?: string
  districtEnergyEf?: number | null
  districtEnergyConsumption?: number | null
  otherGhgEf?: number | null
  otherGhgConsumption?: number | null
  h2kFile?: {
    id: string
    storage?: string | null
    metadata?: {
      size?: number | null
      filename?: string | null
      mimeType?: string | null
    } | null
  } | null
}

function preProcessor(snapshot) {
  const sectionCompletionStatus = R.mergeDeepRight(
    defaultSectionCompletionStatus,
    snapshot.sectionCompletionStatus || {}
  ) as IPart9SectionCompletionStatus
  sectionCompletionStatus.projectInfo = { complete: false, relevant: false }

  return {
    ...snapshot,
    dataEntries: snapshot.dataEntries || [],
    selectedReportRequirementId: snapshot.selectedReport?.requirementId,
    sectionCompletionStatus,
  }
}

export const Part9StepCodeChecklistModel = types.snapshotProcessor(
  types
    .model("Part9StepCodeChecklistModel", {
      id: types.identifier,
      isLoaded: types.maybeNull(types.boolean),
      stage: types.enumeration<EStepCodeChecklistStage[]>(Object.values(EStepCodeChecklistStage)),
      status: types.enumeration<EStepCodeChecklistStatus[]>(Object.values(EStepCodeChecklistStatus)),
      // permit application info
      permitApplicationNumber: types.maybeNull(types.string),
      referenceNumber: types.maybeNull(types.string),
      builder: types.maybeNull(types.string),
      fullAddress: types.maybeNull(types.string),
      jurisdictionName: types.maybeNull(types.string),
      pid: types.maybeNull(types.string),
      // plan, assumed to be based on drawing upload on the permit application
      planAuthor: types.maybeNull(types.string),
      planVersion: types.maybeNull(types.string),
      planDate: types.maybeNull(types.string),
      // user input fields
      buildingType: types.maybeNull(types.enumeration<EStepCodeBuildingType[]>(Object.values(EStepCodeBuildingType))),
      compliancePath: types.maybeNull(
        types.enumeration<EStepCodeCompliancePath[]>(Object.values(EStepCodeCompliancePath))
      ),
      dataEntries: types.frozen<TPart9StepCodeDataEntry[]>(),
      completedBy: types.maybeNull(types.string),
      completedAt: types.maybeNull(types.Date),
      completedByCompany: types.maybeNull(types.string),
      completedByPhone: types.maybeNull(types.string),
      completedByAddress: types.maybeNull(types.string),
      completedByEmail: types.maybeNull(types.string),
      completedByServiceOrganization: types.maybeNull(types.string),
      energyAdvisorId: types.maybeNull(types.string),
      codeco: types.maybeNull(types.boolean),
      pFileNo: types.maybeNull(types.string),
      buildingCharacteristicsSummary: types.maybeNull(StepCodeBuildingCharacteristicsSummaryModel),
      hvacConsumption: types.maybeNull(types.string),
      dhwHeatingConsumption: types.maybeNull(types.string),
      refHvacConsumption: types.maybeNull(types.string),
      refDwhHeatingConsumption: types.maybeNull(types.string),
      epcCalculationAirtightness: types.maybeNull(
        types.enumeration<EStepCodeAirtightnessValue[]>(Object.values(EStepCodeAirtightnessValue))
      ),
      epcCalculationTestingTargetType: types.maybeNull(
        types.enumeration<EStepCodeEPCTestingTargetType[]>(Object.values(EStepCodeEPCTestingTargetType))
      ),
      epcCalculationCompliance: types.maybeNull(types.boolean),
      // calculated / pre-populated fields
      sectionCompletionStatus: types.frozen<IPart9SectionCompletionStatus>(),
      complianceReports: types.array(StepCodeComplianceReportModel),
      selectedReportRequirementId: types.maybeNull(types.string),
      updatedAt: types.maybeNull(types.Date),
      reportDocument: types.maybeNull(types.frozen<IReportDocument>()),
    })
    .extend(withEnvironment())
    .views((self) => ({
      get stepCodeType() {
        return EStepCodeType.part9StepCode
      },
      get dwellingUnitsCount() {
        const report =
          self.complianceReports.find((r) => r.requirementId == self.selectedReportRequirementId) ||
          self.complianceReports[0]
        return report?.energy?.dwellingUnitsCount
      },
      get defaultFormValues() {
        const snapshot = getSnapshot(self)
        const values = renameKeys(
          { buildingCharacteristicsSummary: "buildingCharacteristicsSummaryAttributes" },
          R.pick(
            [
              "referenceNumber",
              "builder",
              "buildingType",
              "compliancePath",
              "completedBy",
              "completedAt",
              "completedByCompany",
              "completedByEmail",
              "completedByAddress",
              "completedByPhone",
              "completedByServiceOrganization",
              "energyAdvisorId",
              "buildingCharacteristicsSummary",
              "hvacConsumption",
              "dhwHeatingConsumption",
              "refHvacConsumption",
              "refDwhHeatingConsumption",
              "epcCalculationAirtightness",
              "epcCalculationTestingTargetType",
              "epcCalculationCompliance",
            ],
            snapshot
          )
        )
        // MST stores dates as epoch ms. The date picker and the API need a Date.
        const formValues = {
          ...values,
          completedAt: snapshot.completedAt == null ? null : new Date(snapshot.completedAt),
        }

        // HUB-5472: Rev. 7 four open heating/cooling lines — pad without dropping existing rows.
        // Read the snapshot: renameKeys is untyped and returns {}.
        const OPEN_LINE_COUNT = 4
        const bcs = snapshot.buildingCharacteristicsSummary
        if (!bcs) return formValues

        const lines = [...(bcs.spaceHeatingCoolingLines || [])]
        while (lines.length < OPEN_LINE_COUNT) {
          lines.push({ details: null, performanceType: null, performanceValue: null })
        }

        return {
          ...formValues,
          buildingCharacteristicsSummaryAttributes: {
            ...bcs,
            spaceHeatingCoolingLines: lines,
          },
        }
      },
      isComplete(key: TPart9NavLinkKey): boolean {
        return self.sectionCompletionStatus[key]?.complete
      },
      isRelevant(key: TPart9NavLinkKey): boolean {
        return self.sectionCompletionStatus[key]?.relevant
      },
      get isMarkedComplete() {
        return self.status == EStepCodeChecklistStatus.complete
      },
      get canMarkComplete(): boolean {
        return canMarkChecklistComplete(self.sectionCompletionStatus)
      },
      get canAccessReview(): boolean {
        return areRelevantSectionsCompleteExcept(self.sectionCompletionStatus, ["review", "report"])
      },
      get canAccessReport(): boolean {
        return canMarkChecklistComplete(self.sectionCompletionStatus)
      },
      get stepRequirementId() {
        const report =
          self.complianceReports.find((r) => r.requirementId == self.selectedReportRequirementId) ||
          self.complianceReports[0]
        return report?.requirementId
      },
    }))
    .views((self) => ({
      get selectedReport(): IStepCodeComplianceReport | null {
        if (!self.complianceReports || self.complianceReports.length === 0) return null
        const found = self.complianceReports.find((r) => r.requirementId == self.selectedReportRequirementId)
        return found || self.complianceReports[0]
      },
      get currentNavLink(): IPart9NavLink | undefined {
        return navLinks.find((l) => self.isRelevant(l.key) && !self.isComplete(l.key))
      },
      get freshReportDocument(): IReportDocument | null {
        if (!self.reportDocument || self.reportDocument.stale) return null
        return self.reportDocument
      },
    }))
    // Not in the API snapshot, so a websocket checklist reload does not clear it.
    .volatile(() => ({
      reportGenerationPending: false,
    }))
    .actions((self) => ({
      markReportDocumentStale() {
        if (!self.reportDocument || self.reportDocument.stale) return
        self.reportDocument = { ...self.reportDocument, stale: true }
        self.reportGenerationPending = false
      },
      clearReportGenerationPending() {
        self.reportGenerationPending = false
      },
    }))
    .actions((self) => ({
      load: flow(function* (): Generator<Promise<unknown>, void> {
        const response = yield self.environment.api.fetchPart9Checklist(self.id)
        if (response.ok) {
          // Explicitly include isLoaded in the snapshot to ensure it's preserved
          // This is critical: applySnapshot completely replaces state, so if isLoaded isn't in
          // the snapshot, it gets reset to null. Setting it here ensures it's set during
          // the snapshot application, not after, avoiding timing issues with MobX reactions.
          const snapshotData = { ...preProcessor(response.data.data), isLoaded: true }
          applySnapshot(self, snapshotData)
        }
      }),
      setSelectedReport(requirementId: string) {
        self.selectedReportRequirementId = requirementId
      },
      completeSection: flow(function* (key: TPart9NavLinkKey): Generator<Promise<unknown>, boolean> {
        let updatedStatus = R.clone(self.sectionCompletionStatus)
        updatedStatus[key] = { complete: true, relevant: true }

        const values: Record<string, any> = { sectionCompletionStatus: updatedStatus }
        const requestOptions = key === "review" ? { reportGenerationRequested: true } : undefined
        if (key === "report") {
          if (!self.canMarkComplete) return false
          values.status = EStepCodeChecklistStatus.complete
        }

        const response = yield self.environment.api.updatePart9Checklist(self.id, values, requestOptions)
        if (response.ok) {
          const snapshotData = { ...preProcessor(response.data.data), isLoaded: true }
          applySnapshot(self, snapshotData)
          if (key !== "report") {
            self.markReportDocumentStale()
          }
          if (requestOptions?.reportGenerationRequested) {
            self.reportGenerationPending = true
          }
          return true
        }
        return false
      }),
      regenerateReport: flow(function* (): Generator<Promise<unknown>, boolean> {
        const response = yield self.environment.api.updatePart9Checklist(
          self.id,
          { sectionCompletionStatus: self.sectionCompletionStatus },
          { reportGenerationRequested: true }
        )
        if (response.ok) {
          const snapshotData = { ...preProcessor(response.data.data), isLoaded: true }
          applySnapshot(self, snapshotData)
          self.markReportDocumentStale()
          self.reportGenerationPending = true
          return true
        }
        return false
      }),
      bulkUpdateCompletionStatus: flow(function* (
        updatedSections: DeepPartial<IPart9SectionCompletionStatus>
      ): Generator<Promise<unknown>, boolean> {
        let updatedStatus = R.clone(self.sectionCompletionStatus)
        updatedStatus = R.mergeDeepRight(updatedStatus, updatedSections) as IPart9SectionCompletionStatus
        const response = yield self.environment.api.updatePart9Checklist(self.id, {
          sectionCompletionStatus: updatedStatus,
        })
        if (response.ok) {
          const snapshotData = { ...preProcessor(response.data.data), isLoaded: true }
          applySnapshot(self, snapshotData)
          self.markReportDocumentStale()
          return true
        }
        return false
      }),
      update: flow(function* (values, options?: Record<string, any>): Generator<Promise<unknown>, boolean> {
        const response = yield self.environment.api.updatePart9Checklist(self.id, values, options)
        if (response.ok) {
          const snapshotData = { ...preProcessor(response.data.data), isLoaded: true }
          applySnapshot(self, snapshotData)
          self.markReportDocumentStale()
          return true
        }
        return false
      }),
    })),
  { preProcessor }
)

export interface IPart9StepCodeChecklist extends Instance<typeof Part9StepCodeChecklistModel> {}
