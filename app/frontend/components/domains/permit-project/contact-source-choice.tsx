import { Box, Radio, RadioGroup, Text, VStack } from "@chakra-ui/react"
import React from "react"
import { useTranslation } from "react-i18next"

export const ContactSourceChoice = ({
  useProfile,
  profileEmail,
  profilePhone,
  onChange,
  children,
}: {
  useProfile: boolean
  profileEmail?: string | null
  profilePhone?: string | null
  onChange: (useProfile: boolean) => void
  children: React.ReactNode
}) => {
  const { t } = useTranslation()
  const valueOrEmpty = (value?: string | null) => value?.trim() || t("ui.notProvided")

  return (
    <VStack align="stretch" spacing={4}>
      <RadioGroup value={useProfile ? "profile" : "project"} onChange={(next) => onChange(next === "profile")}>
        <VStack align="stretch" spacing={3}>
          <Radio value="profile" alignItems="flex-start">
            <Text fontSize="md">{t("permitProject.people.shareContactSourceProfile")}</Text>
          </Radio>
          <Radio value="project" alignItems="flex-start">
            <Text fontSize="md">{t("permitProject.people.shareContactSourceProject")}</Text>
          </Radio>
        </VStack>
      </RadioGroup>
      {useProfile ? (
        <Box as="dl">
          <Text as="dt" fontSize="xs" fontWeight="bold" color="text.secondary">
            {t("permitProject.people.personalDetailsFields.email")}
          </Text>
          <Text as="dd" fontSize="md" mb={2}>
            {valueOrEmpty(profileEmail)}
          </Text>
          <Text as="dt" fontSize="xs" fontWeight="bold" color="text.secondary">
            {t("permitProject.people.personalDetailsFields.phone")}
          </Text>
          <Text as="dd" fontSize="md">
            {valueOrEmpty(profilePhone)}
          </Text>
        </Box>
      ) : (
        <VStack align="stretch" spacing={4}>
          {children}
        </VStack>
      )}
    </VStack>
  )
}
