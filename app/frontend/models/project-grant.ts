import { Instance, types } from "mobx-state-tree"
import { EProjectGrantKind } from "../types/enums"

export const ProjectGrantModel = types.model("ProjectGrantModel", {
  id: types.identifier,
  kind: types.enumeration(Object.values(EProjectGrantKind)),
  projectMembershipId: types.string,
  permitApplicationId: types.maybeNull(types.string),
  requirementBlockId: types.maybeNull(types.string),
  memberName: types.maybeNull(types.string),
})

export interface IProjectGrant extends Instance<typeof ProjectGrantModel> {}
