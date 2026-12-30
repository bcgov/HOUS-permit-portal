import { Button, Flex, IconButton, SimpleGrid } from "@chakra-ui/react"
import { Pencil, Plus, X } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React, { useEffect, useState } from "react"
import { useFieldArray, useFormContext, useWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { EFlashMessageStatus } from "../../../../types/enums"
import { IContact, TJurisdictionFieldValues } from "../../../../types/types"
import { CustomMessageBox } from "../../../shared/base/custom-message-box"
import { EmailFormControl } from "../../../shared/form/email-form-control"
import { TextFormControl } from "../../../shared/form/input-form-control"
import { JurisdictionAboutContactCard } from "../../../shared/jurisdiction/jurisdiction-about-contact-card"

const columns = { base: 1, md: 2, xl: 3 }

export const ContactGrid = observer(({ contacts }: { contacts: IContact[] }) => {
  if (!contacts.length) return null

  return (
    <SimpleGrid columns={columns} spacing={4} w="full">
      {contacts.map((contact, index) => (
        <JurisdictionAboutContactCard key={contact.id ?? index} contact={contact} />
      ))}
    </SimpleGrid>
  )
})

export function ContactGridEditor() {
  const { t } = useTranslation()
  const [isEditing, setIsEditing] = useState(false)

  return (
    <Flex direction="column" border="1px dashed" borderColor="border.light" p={1} gap={1}>
      <Flex justify="flex-end" w="full">
        <Button
          variant="primary"
          size="xs"
          leftIcon={<Pencil size={12} />}
          onClick={() => setIsEditing((current) => !current)}
        >
          {isEditing ? t("ui.done") : t("ui.edit")}
        </Button>
      </Flex>
      {isEditing ? <ContactGridFields /> : <ContactGridPreview />}
    </Flex>
  )
}

function ContactGridPreview() {
  const { t } = useTranslation()
  const { control } = useFormContext<TJurisdictionFieldValues>()
  const contacts = useWatch({ control, name: "contactsAttributes" })

  if (!contacts.length) {
    return (
      <CustomMessageBox
        status={EFlashMessageStatus.info}
        description={t("jurisdiction.edit.contactsEmptyState")}
        px={6}
        py={4}
      />
    )
  }

  return <ContactGrid contacts={contacts} />
}

function ContactGridFields() {
  const { control } = useFormContext()
  const { fields, append, remove } = useFieldArray({ control, name: "contactsAttributes" })

  const defaultContactValues = {
    firstName: "",
    lastName: "",
    title: "",
    department: "",
    email: "",
    phone: "",
    extension: "",
    editing: true,
  }

  return (
    <SimpleGrid columns={columns} spacing={4} w="full">
      {fields.map((contact, index) => (
        <ContactFields key={contact.id} index={index} remove={remove} />
      ))}
      <IconButton
        minH={500}
        h="full"
        w="full"
        variant="secondary"
        borderColor="border.light"
        icon={<Plus size={40} />}
        aria-label="add contact"
        onClick={() => append(defaultContactValues)}
      />
    </SimpleGrid>
  )
}

interface IContactFieldsProps {
  remove: (number) => void
  index: number
}

export type TContactFieldsValues = {
  name: string
  title: string
  department: string
  email: string
  phone: string
  cell: string
  extension: string
}

const ContactFields = ({ index, remove }: IContactFieldsProps) => {
  const { t } = useTranslation()
  const { control, setValue } = useFormContext()
  const phone = useWatch({ control, name: `contactsAttributes.${index}.phone` })
  const hasPhone = String(phone ?? "").trim().length > 0

  useEffect(() => {
    if (!hasPhone) setValue(`contactsAttributes.${index}.extension`, "")
  }, [hasPhone, index, setValue])

  return (
    <Flex direction="column" gap={2} border="1px solid" borderColor="border.light" p={4} bgColor="greys.grey10">
      <Flex justify="flex-end">
        <IconButton variant="tertiary" icon={<X />} aria-label={"remove contact"} onClick={() => remove(index)} />
      </Flex>
      <TextFormControl
        label={t("contact.fields.firstName")}
        fieldName={`contactsAttributes.${index}.firstName`}
        required
      />
      <TextFormControl
        label={t("contact.fields.lastName")}
        fieldName={`contactsAttributes.${index}.lastName`}
        required
      />
      <TextFormControl label={t("contact.fields.title")} fieldName={`contactsAttributes.${index}.title`} required />
      <TextFormControl
        label={t("contact.fields.department")}
        fieldName={`contactsAttributes.${index}.department`}
        required
      />
      <EmailFormControl validate fieldName={`contactsAttributes.${index}.email`} />
      <TextFormControl label={t("contact.fields.phone")} fieldName={`contactsAttributes.${index}.phone`} />
      <TextFormControl
        label={t("contact.fields.extension")}
        fieldName={`contactsAttributes.${index}.extension`}
        isDisabled={!hasPhone}
      />
    </Flex>
  )
}
