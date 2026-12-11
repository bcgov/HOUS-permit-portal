import {
  Box,
  Button,
  Container,
  Heading,
  List,
  ListItem,
  Radio,
  RadioGroup,
  Stack,
  Text,
  VStack,
} from "@chakra-ui/react"
import { CaretLeft } from "@phosphor-icons/react"
import React, { useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { useMst } from "../../../../setup/root"
import { EFlashMessageStatus, EStepCodeType } from "../../../../types/enums"
import { CustomMessageBox } from "../../../shared/base/custom-message-box"
import { RouterLinkButton } from "../../../shared/navigation/router-link-button"
import { defaultSectionCompletionStatus } from "../../step-code/part-3/sidebar/nav-sections"
import { defaultSectionCompletionStatus as defaultPart9SectionCompletionStatus } from "../../step-code/part-9/sidebar/nav-sections"

const i18nPrefix = "projectReadinessTools.startCheckStepCodeRequirementsScreen"

export const SelectStepCodeRequirementsScreen = () => {
  const { t } = useTranslation()
  const { stepCodeStore } = useMst()
  const { createPart9StepCode, createPart3StepCode } = stepCodeStore
  const navigate = useNavigate()
  const [stepCodeTypeValue, setStepCodeTypeValue] = useState<EStepCodeType | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [showMissingTypeError, setShowMissingTypeError] = useState(false)

  const handleNextClick = async () => {
    if (!stepCodeTypeValue) {
      setShowMissingTypeError(true)
      return
    }

    setIsCreating(true)
    let result

    if (stepCodeTypeValue === EStepCodeType.part3StepCode) {
      result = await createPart3StepCode({
        preConstructionChecklistAttributes: { sectionCompletionStatus: defaultSectionCompletionStatus },
      })
      if (result?.ok) {
        navigate(`/part-3-step-code/${result.data.id}`)
      } else {
        setIsCreating(false)
      }
    } else if (stepCodeTypeValue === EStepCodeType.part9StepCode) {
      result = await createPart9StepCode({
        preConstructionChecklistAttributes: { sectionCompletionStatus: defaultPart9SectionCompletionStatus },
      })
      if (result?.ok) {
        navigate(`/part-9-step-code/${result.data.id}`)
      } else {
        setIsCreating(false)
      }
    }
  }

  return (
    <Container maxW="container.lg" py={16}>
      <VStack align="start" spacing={8}>
        <RouterLinkButton
          variant="link"
          to="/project-readiness-tools/create-a-step-codes-compliance-report"
          leftIcon={<CaretLeft size={20} />}
        >
          {t("ui.back")}
        </RouterLinkButton>
        <VStack align="start" spacing={4} w="100%">
          {showMissingTypeError && (
            <CustomMessageBox
              status={EFlashMessageStatus.error}
              title={t(`${i18nPrefix}.missingTypeTitle`)}
              description={t(`${i18nPrefix}.missingTypeDescription`)}
            />
          )}
          <Heading as="h1" size="lg">
            {t(`${i18nPrefix}.title`)}
          </Heading>
          <Text>{t(`${i18nPrefix}.description`)}</Text>
          <Box pl={4}>
            <List spacing={3}>
              <ListItem>
                <Text>
                  <strong>{t(`${i18nPrefix}.part3Buildings.title`)}</strong>:{" "}
                  {t(`${i18nPrefix}.part3Buildings.description`)}
                </Text>
              </ListItem>
              <ListItem>
                <Text>
                  <strong>{t(`${i18nPrefix}.part9Buildings.title`)}</strong>:{" "}
                  {t(`${i18nPrefix}.part9Buildings.description`)}
                </Text>
              </ListItem>
              <ListItem>
                <Text>
                  <strong>{t(`${i18nPrefix}.otherBuildingTypes.title`)}</strong>:{" "}
                  {t(`${i18nPrefix}.otherBuildingTypes.description`)}
                </Text>
              </ListItem>
            </List>
          </Box>
          <Text pt={4}>{t(`${i18nPrefix}.question`)}</Text>
          <RadioGroup
            onChange={(nextValue) => {
              setStepCodeTypeValue(nextValue as EStepCodeType)
              setShowMissingTypeError(false)
            }}
            value={stepCodeTypeValue}
          >
            <Stack direction="column">
              <Radio value={EStepCodeType.part3StepCode}>{t(`${i18nPrefix}.part3`)}</Radio>
              <Radio value={EStepCodeType.part9StepCode}>{t(`${i18nPrefix}.part9`)}</Radio>
            </Stack>
          </RadioGroup>
          <Box pt={4}>
            <Button onClick={handleNextClick} variant="primary" isLoading={isCreating} isDisabled={isCreating}>
              {t(`${i18nPrefix}.next`)}
            </Button>
          </Box>
        </VStack>
      </VStack>
    </Container>
  )
}
