import { Box, Button, Checkbox, Container, Flex, Heading, HStack, Text, VStack } from "@chakra-ui/react"
import { CaretLeft, Info } from "@phosphor-icons/react"
import { t } from "i18next"
import { observer } from "mobx-react-lite"
import React, { useEffect, useState } from "react"
import { Controller, FormProvider, useForm } from "react-hook-form"
import { useLocation, useNavigate } from "react-router-dom"
import { useMst } from "../../../setup/root"
import { EFlashMessageStatus } from "../../../types/enums"
import { ISiteOption } from "../../../types/types"
import { CustomMessageBox } from "../../shared/base/custom-message-box"
import { BackButton } from "../../shared/buttons/back-button"
import { EmailFormControl } from "../../shared/form/email-form-control"
import { PhoneFormControl, TextFormControl } from "../../shared/form/input-form-control"
import { RouterLinkButton } from "../../shared/navigation/router-link-button"
import { SitesSelect } from "../../shared/select/selectors/sites-select"
import { Can } from "../../shared/user/can"
import { NewPermitProjectSandboxSelect } from "./new-permit-project-sandbox-select"

type TCreatePermitProjectFormData = {
  title: string
  pid?: string
  site?: ISiteOption
  jurisdictionId?: string
  projectContactEmail: string
  projectContactPhone: string
}

export const NewPermitProjectScreen = observer(() => {
  const { permitProjectStore, jurisdictionStore, sandboxStore, userStore } = useMst()
  const currentUser = userStore.currentUser
  const formMethods = useForm<TCreatePermitProjectFormData>({
    mode: "onChange",
    reValidateMode: "onChange",
    defaultValues: {
      title: "",
      pid: "",
      site: null as ISiteOption,
      jurisdictionId: "",
      projectContactEmail: currentUser?.email ?? "",
      projectContactPhone: currentUser?.phoneNumber ?? "",
    },
  })

  const { handleSubmit, formState, control, watch, getValues, setValue, clearErrors } = formMethods
  const [manualContact, setManualContact] = useState({ email: "", phone: "" })
  const [useProfileInfo, setUseProfileInfo] = useState(false)
  const { isSubmitting } = formState
  const navigate = useNavigate()
  const location = useLocation()
  const requestedBackTo = (location.state as { backTo?: unknown } | null)?.backTo
  const backTo =
    typeof requestedBackTo === "string" && requestedBackTo.startsWith("/") && !requestedBackTo.startsWith("//")
      ? requestedBackTo
      : "/projects"
  const { isSandboxActive } = sandboxStore

  const jurisdictionId = watch("jurisdictionId")
  const selectedJurisdiction = jurisdictionId ? jurisdictionStore.getJurisdictionById(jurisdictionId) : null
  const sandboxOptions = selectedJurisdiction?.sandboxOptions ?? []
  const currentUserJurisdictionId = userStore.currentUser?.jurisdiction?.id
  const showOutsideTrainingJurisdictionError =
    isSandboxActive && !!jurisdictionId && !!currentUserJurisdictionId && jurisdictionId !== currentUserJurisdictionId

  useEffect(() => {
    if (jurisdictionId) {
      jurisdictionStore.fetchJurisdiction(jurisdictionId)
    }
  }, [jurisdictionId])

  const handleUseProfileInfo = (checked: boolean) => {
    setUseProfileInfo(checked)
    if (checked) {
      setManualContact({
        email: getValues("projectContactEmail") ?? "",
        phone: getValues("projectContactPhone") ?? "",
      })
      setValue("projectContactEmail", currentUser?.email ?? "")
      setValue("projectContactPhone", currentUser?.phoneNumber ?? "")
      clearErrors(["projectContactEmail", "projectContactPhone"])
      return
    }
    setValue("projectContactEmail", manualContact.email)
    setValue("projectContactPhone", manualContact.phone)
  }

  const onSubmit = async (values: TCreatePermitProjectFormData) => {
    const projectContactEmail = values.projectContactEmail?.trim() ?? ""
    const projectContactPhone = values.projectContactPhone?.trim() ?? ""
    if (!useProfileInfo && !projectContactEmail && !projectContactPhone) {
      formMethods.setError("projectContactEmail", { message: t("permitProject.new.contactRequired") })
      return
    }

    const siteCoordinates = values.site?.coordinates
    const params = {
      title: values.title?.trim(),
      fullAddress: values.site?.label,
      pid: values.pid,
      jurisdictionId: values.jurisdictionId,
      projectContactEmail: useProfileInfo ? "" : projectContactEmail,
      projectContactPhone: useProfileInfo ? "" : projectContactPhone,
      useProfileContact: useProfileInfo,
      ...(!values.pid && siteCoordinates?.length >= 2
        ? { longitude: siteCoordinates[0], latitude: siteCoordinates[1] }
        : {}),
    }
    const result = await permitProjectStore.createPermitProject(params)
    if (result.ok && result.data) {
      navigate(`/projects/${result.data.id}`)
    }
  }

  return (
    <Container maxW="container.lg" py={10}>
      <Flex direction="column" gap={6}>
        <RouterLinkButton variant="link" to={backTo} leftIcon={<CaretLeft size={24} />}>
          {backTo === "/projects" ? t("permitProject.back") : t("ui.back")}
        </RouterLinkButton>
        <Heading mb={6}>{t("permitProject.new.title")}</Heading>
      </Flex>
      <FormProvider {...formMethods}>
        <Box as="form" onSubmit={handleSubmit(onSubmit)}>
          <VStack spacing={8} align="stretch">
            {showOutsideTrainingJurisdictionError && (
              <CustomMessageBox
                status={EFlashMessageStatus.error}
                title={t("permitProject.new.sandboxJurisdictionMismatchTitle")}
                description={t("permitProject.new.sandboxJurisdictionMismatchDescription")}
              />
            )}

            <Flex direction="column" gap={2} w={{ base: "full", md: "50%" }}>
              <Heading as="h2" variant="yellowline">
                {t("permitProject.new.nameHeading")}
              </Heading>
              <Text>{t("permitProject.new.nameDescription")}</Text>
              <TextFormControl
                fieldName="title"
                label={t("permitProject.new.nameLabel")}
                hint={t("permitProject.new.nameHint")}
              />
            </Flex>

            <Flex direction="column" gap={2} w={{ base: "full", md: "50%" }}>
              <Heading as="h2" variant="yellowline">
                {t("permitProject.new.contactHeading")}
              </Heading>
              <Text>{t("permitProject.new.contactDescription")}</Text>
              <EmailFormControl
                fieldName="projectContactEmail"
                label={t("permitProject.people.personalDetailsFields.email")}
                validate
                inputProps={{ isDisabled: useProfileInfo }}
              />
              <PhoneFormControl
                fieldName="projectContactPhone"
                label={t("permitProject.people.personalDetailsFields.phone")}
                inputProps={{ isDisabled: useProfileInfo }}
              />
              <Checkbox isChecked={useProfileInfo} onChange={(event) => handleUseProfileInfo(event.target.checked)}>
                {t("permitProject.people.shareContactUseProfile")}
              </Checkbox>
            </Flex>

            <Flex direction="column" gap={2}>
              <Heading as="h2" variant="yellowline">
                {t("permitProject.new.fullAddressHeading")}
              </Heading>
              <Controller
                name="site"
                control={control}
                render={({ field: { onChange, value } }) => (
                  <SitesSelect
                    onChange={onChange}
                    selectedOption={value}
                    pidName="pid"
                    siteName="site"
                    jurisdictionIdFieldName="jurisdictionId"
                    jurisdictionRequired
                  />
                )}
              />
            </Flex>

            {sandboxOptions.length > 0 && (
              <Can action="jurisdiction:create">
                <Box w={{ base: "full", md: "50%" }}>
                  <Flex
                    gap={4}
                    borderRadius="lg"
                    border="1px solid"
                    borderColor="semantic.special"
                    background="semantic.specialLight"
                    p={6}
                  >
                    <Info />
                    <Flex direction="column">
                      <Heading>{t("sandbox.switch.superAdminAvailable")}</Heading>
                      <Text mb={4}>{t("sandbox.switch.testingPurposes")}</Text>

                      <NewPermitProjectSandboxSelect options={sandboxOptions} />
                    </Flex>
                  </Flex>
                </Box>
              </Can>
            )}

            <HStack>
              <BackButton>{t("ui.back")}</BackButton>
              <Button
                variant="primary"
                isLoading={isSubmitting}
                type="submit"
                isDisabled={showOutsideTrainingJurisdictionError}
              >
                {t("permitProject.new.createButton")}
              </Button>
            </HStack>
          </VStack>
        </Box>
      </FormProvider>
    </Container>
  )
})
