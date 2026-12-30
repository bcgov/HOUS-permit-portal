import { Box, Button, Flex, SimpleGrid, Text, Textarea } from "@chakra-ui/react"
import { Clock, ListBullets, MapPin, Pencil } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React, { useState } from "react"
import { Controller, useFormContext, useWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { IJurisdiction } from "../../../models/jurisdiction"
import { TJurisdictionFieldValues } from "../../../types/types"

export const JURISDICTION_ABOUT_TWO_LINE_MAX_CHARS = 140

export const JURISDICTION_ABOUT_OFFICE_ADDRESS_MAX_CHARS = 500

export function jurisdictionAboutSnippetHasContent(
  processingTimeHtml?: string | null,
  keyStagesHtml?: string | null,
  officeAddress?: string | null
): boolean {
  return [processingTimeHtml, keyStagesHtml, officeAddress].some((v) => (v ?? "").trim().length > 0)
}

const EDIT_ROW_MIN_H = 6
const SNIPPET_CARD_MIN_H = "106px"

const SNIPPET_FIELD_ORDER = ["processingTimeHtml", "keyStagesHtml", "officeAddress"] as const
type TSnippetFieldName = (typeof SNIPPET_FIELD_ORDER)[number]
type TEditableSnippetFieldName = Exclude<TSnippetFieldName, "officeAddress">

const icons = {
  processingTimeHtml: Clock,
  keyStagesHtml: ListBullets,
  officeAddress: MapPin,
}

const titles = {
  processingTimeHtml: "jurisdiction.aboutSnippets.processingTimeTitle",
  keyStagesHtml: "jurisdiction.aboutSnippets.keyStagesTitle",
  officeAddress: "jurisdiction.aboutSnippets.officeAddressTitle",
} as const

function SnippetCard({
  fieldName,
  text,
  isEditor = false,
  editButton,
  children,
}: {
  fieldName: TSnippetFieldName
  text: string
  isEditor?: boolean
  editButton?: React.ReactNode
  children?: React.ReactNode
}) {
  const { t } = useTranslation()
  const Icon = icons[fieldName]

  return (
    <Box
      border={isEditor ? "1px dashed" : "none"}
      borderColor={isEditor ? "border.light" : undefined}
      p={isEditor ? 1 : 0}
      w="full"
      h="full"
      minW={0}
      display="flex"
      flexDirection="column"
    >
      <Flex direction="column" gap={1} flex={1} minH={0} minW={0}>
        {isEditor && (
          <Flex justify="flex-end" align="center" minH={EDIT_ROW_MIN_H} flexShrink={0}>
            {editButton}
          </Flex>
        )}
        <Box bg="theme.blueLight" borderRadius="md" p={4} minH={SNIPPET_CARD_MIN_H} flex={1} role="group">
          <Flex gap={4} align="flex-start">
            <Icon size={32} color="var(--chakra-colors-theme-blueAlt)" weight="regular" />
            <Flex direction="column" py={1} flex={1} minW={0}>
              <Text fontWeight="bold" color="theme.blueAlt" fontSize="md">
                {t(titles[fieldName])}
              </Text>
              {children ?? (
                <Text fontSize="md" color="theme.blueAlt" whiteSpace="pre-wrap">
                  {text}
                </Text>
              )}
            </Flex>
          </Flex>
        </Box>
      </Flex>
    </Box>
  )
}

export const JurisdictionAboutSnippetCards = observer(({ jurisdiction }: { jurisdiction: IJurisdiction }) => {
  const visibleFields = SNIPPET_FIELD_ORDER.filter((name) => jurisdiction[name]?.trim())
  if (!visibleFields.length) return null

  return (
    <SimpleGrid columns={{ base: 1, md: visibleFields.length }} spacing={6} w="full" alignItems="stretch">
      {visibleFields.map((name) => (
        <SnippetCard key={name} fieldName={name} text={jurisdiction[name]} />
      ))}
    </SimpleGrid>
  )
})

export function JurisdictionAboutSnippetEditor() {
  const { t } = useTranslation()
  const { control, trigger } = useFormContext<TJurisdictionFieldValues>()
  const [editingField, setEditingField] = useState<TEditableSnippetFieldName | null>(null)
  const officeAddress = useWatch({ control, name: "officeAddress" })

  return (
    <SimpleGrid columns={{ base: 1, md: SNIPPET_FIELD_ORDER.length }} spacing={6} w="full" alignItems="stretch">
      {SNIPPET_FIELD_ORDER.map((fieldName) => {
        if (fieldName === "officeAddress") {
          return <SnippetCard key={fieldName} fieldName={fieldName} text={officeAddress} isEditor />
        }

        const isEditing = editingField === fieldName

        return (
          <Controller
            key={fieldName}
            name={fieldName}
            control={control}
            rules={{
              maxLength: {
                value: JURISDICTION_ABOUT_TWO_LINE_MAX_CHARS,
                message: t("jurisdiction.aboutSnippets.maxLengthTwoLines", {
                  max: JURISDICTION_ABOUT_TWO_LINE_MAX_CHARS,
                }),
              },
            }}
            render={({ field: { value, onChange }, fieldState }) => (
              <SnippetCard
                fieldName={fieldName}
                text={value.trim() ? value : t("jurisdiction.aboutSnippets.emptyHint")}
                isEditor
                editButton={
                  <Button
                    variant="primary"
                    size="xs"
                    leftIcon={<Pencil size={12} />}
                    aria-label={isEditing ? t("ui.done") : t("ui.edit")}
                    onClick={async () => {
                      if (isEditing) {
                        const valid = await trigger(fieldName)
                        if (valid) setEditingField(null)
                      } else {
                        setEditingField(fieldName)
                      }
                    }}
                  >
                    {isEditing ? t("ui.done") : t("ui.edit")}
                  </Button>
                }
              >
                {isEditing ? (
                  <>
                    <Textarea
                      value={value}
                      onChange={(e) => onChange(e.target.value)}
                      rows={2}
                      maxLength={JURISDICTION_ABOUT_TWO_LINE_MAX_CHARS}
                      resize="none"
                      minH="unset"
                      fontSize="sm"
                      bg="greys.white"
                      borderColor={fieldState.error ? "semantic.error" : "border.light"}
                      _focusVisible={{ borderColor: "theme.blueAlt" }}
                      placeholder={t("jurisdiction.aboutSnippets.placeholder")}
                      aria-label={t(titles[fieldName])}
                      aria-invalid={!!fieldState.error}
                      sx={{ fieldSizing: "content" }}
                    />
                    {fieldState.error?.message ? (
                      <Text fontSize="xs" color="semantic.error" role="alert">
                        {fieldState.error.message}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </SnippetCard>
            )}
          />
        )
      })}
    </SimpleGrid>
  )
}
