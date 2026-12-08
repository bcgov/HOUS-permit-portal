import { Box, FormControl, FormLabel, InputGroup, useBreakpointValue, VStack } from "@chakra-ui/react"
import { observer } from "mobx-react-lite"
import React, { useState } from "react"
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
    const [selectedSite, setSelectedSite] = useState<string | null>(null)
    const [selectedOption, setSelectedOption] = useState<IOption | null>(displayAddress)
    const [searchKey, setSearchKey] = useState(0)
    const [manualJurisdiction, setManualJurisdiction] = useState<IJurisdiction | null>(null)
    const isMobile = useBreakpointValue({ base: true, md: false })
    const isHomePage = location.pathname === "/about"
    const { geocoderStore, jurisdictionStore } = useMst()
    const { addJurisdiction } = jurisdictionStore

    const methods = useForm<IStepCodeAddressSearchForm>({
      defaultValues: {
        address: displayAddress ?? undefined,
      },
    })
    const { control } = methods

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
                  setSelectedSite(option?.value ?? null)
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

export default StepCodeAddressSearch
