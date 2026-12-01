import { Box, FormControl, FormLabel, InputGroup, useBreakpointValue, VStack } from "@chakra-ui/react"
import { observer } from "mobx-react-lite"
import React, { useEffect, useRef, useState } from "react"
import { Controller, FormProvider, useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { IJurisdiction } from "../../../models/jurisdiction"
import { useMst } from "../../../setup/root"
import { IOption } from "../../../types/types"
import { JurisdictionSelect } from "../select/selectors/jurisdiction-select"
import { StepCodeLookupAddressSelect } from "../select/selectors/step-code-lookup-address-select"

interface IStepCodeAddressSearchForm {
  address: IOption
}

interface IStepCodeAddressSearchProps {
  initialAddress?: string | null
  onJurisdictionFound?: (jurisdiction: IJurisdiction | null, address?: string) => void
  setShowError: (show: boolean) => void
  showError: boolean
}

const StepCodeAddressSearch = observer(
  ({ initialAddress, onJurisdictionFound, setShowError, showError }: IStepCodeAddressSearchProps) => {
    const { t } = useTranslation()
    const navigate = useNavigate()
    const trimmedInitialAddress = initialAddress?.trim() || ""
    const displayAddress = trimmedInitialAddress ? { label: trimmedInitialAddress, value: trimmedInitialAddress } : null
    const [selectedSite, setSelectedSite] = useState<number | null>(null)
    const [selectedOption, setSelectedOption] = useState<IOption | null>(displayAddress)
    const [searchKey, setSearchKey] = useState(0)
    const [manualJurisdiction, setManualJurisdiction] = useState<IJurisdiction | null>(null)
    const didResolveInitialAddress = useRef(false)
    const isMobile = useBreakpointValue({ base: true, md: false })
    const isHomePage = location.pathname === "/about"
    const { geocoderStore, jurisdictionStore } = useMst()
    const { addJurisdiction } = jurisdictionStore

    const methods = useForm<IStepCodeAddressSearchForm>({
      defaultValues: {
        address: displayAddress,
      },
    })
    const { control, setValue } = methods

    useEffect(() => {
      if (!trimmedInitialAddress || didResolveInitialAddress.current) return
      let cancelled = false
      ;(async () => {
        const options = await geocoderStore.fetchSiteOptions(trimmedInitialAddress)
        if (cancelled) return
        didResolveInitialAddress.current = true
        const match = matchingSiteOption(trimmedInitialAddress, options)
        // ponytail: projects store the address string, not a geocoder site id. Show that string
        // until a returned option has the same address and a real site id.
        const option = match ?? { label: trimmedInitialAddress, value: trimmedInitialAddress }
        setSelectedOption(option)
        if (match?.value) setSelectedSite(match.value as number)
        setValue("address", option)
      })()
      return () => {
        cancelled = true
      }
    }, [geocoderStore, setValue, trimmedInitialAddress])

    const goToStepCodeRequirements = (jurisdiction: IJurisdiction, address: string) => {
      navigate(`/jurisdictions/${jurisdiction.slug}/step-code-requirements?address=${encodeURIComponent(address)}`)
    }

    const handleCheckAddress = async () => {
      if (!selectedSite) {
        onJurisdictionFound?.(null)
        setShowError(true)
        setSelectedSite(null)
        return
      }

      const result = await geocoderStore.fetchGeocodedJurisdiction(String(selectedSite))
      const jurisdiction = result?.jurisdiction
      const addressLabel = selectedOption?.label || ""

      if (!jurisdiction) {
        onJurisdictionFound?.(null)
        setShowError(true)
        setSelectedSite(null)
        return
      }

      if (isHomePage) {
        onJurisdictionFound?.(jurisdiction, addressLabel)
        setSearchKey((k) => k + 1)
        setSelectedSite(null)
        setSelectedOption(null)
      } else if (onJurisdictionFound) {
        // Landing (and other inline lookups) keep the 3-link panel on-page
        onJurisdictionFound(jurisdiction, addressLabel)
      } else {
        goToStepCodeRequirements(jurisdiction, addressLabel)
      }
    }

    return (
      <FormProvider {...methods}>
        <VStack w="full" spacing={0}>
          <Controller
            key={searchKey}
            name="address"
            control={control}
            render={({ field }) => (
              <StepCodeLookupAddressSelect
                value={field.value}
                onChange={(option) => {
                  field.onChange(option)
                  setSelectedSite(option?.value as number)
                  setSelectedOption(option)
                }}
                onButtonClick={handleCheckAddress}
                isButtonDisabled={!selectedSite}
                buttonText={t(
                  "home.projectReadinessTools.lookUpStepCodesRequirementsForYourProjectScreen.checkAddress"
                )}
                showError={showError}
                setShowError={setShowError}
              />
            )}
          />
          <Box aria-live="polite" w={"full"}>
            {showError && (
              <FormControl w="full" zIndex={1} mt={4}>
                <FormLabel fontWeight="bold">{t("ui.cityOrJurisdiction")}</FormLabel>
                <InputGroup w={isMobile ? "100%" : "57%"}>
                  <JurisdictionSelect
                    onChange={(value) => {
                      if (value) addJurisdiction(value)
                      setManualJurisdiction(value)
                      const addressLabel = selectedOption?.label || ""
                      if (onJurisdictionFound) {
                        onJurisdictionFound(value, addressLabel)
                      } else if (value) {
                        goToStepCodeRequirements(value, addressLabel)
                      }
                      setShowError(false) // hide the error and dropdown once selected
                    }}
                    selectedOption={{ label: manualJurisdiction?.reverseQualifiedName, value: manualJurisdiction }}
                    menuPortalTarget={document.body}
                  />
                </InputGroup>
              </FormControl>
            )}
          </Box>
        </VStack>
      </FormProvider>
    )
  }
)

function matchingSiteOption(address: string, options: unknown): IOption | null {
  if (!Array.isArray(options)) return null
  const target = normalizeAddress(address)
  return (
    options.find((option: IOption) => {
      const label = option?.label?.trim()
      const value = option?.value
      return Boolean(label && value && value !== address && normalizeAddress(label) === target)
    }) ?? null
  )
}

function normalizeAddress(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

export default StepCodeAddressSearch
