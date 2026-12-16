export const configurePermitInformationParam = "configurePermitInformation"

export function permitApplicationInfoPath(
  requirementTemplateId: string,
  jurisdictionId?: string | null,
  address?: string | null
) {
  const path = `/permit-application-info/${requirementTemplateId}`
  const params = new URLSearchParams()
  if (jurisdictionId) params.set("jurisdictionId", jurisdictionId)
  const trimmedAddress = address?.trim()
  if (trimmedAddress) params.set("address", trimmedAddress)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

export function configurePermitInformationPath(requirementTemplateId: string) {
  return `/requirement-templates?${configurePermitInformationParam}=${encodeURIComponent(requirementTemplateId)}`
}
