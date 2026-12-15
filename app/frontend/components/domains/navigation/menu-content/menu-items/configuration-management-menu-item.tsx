import { Gear } from "@phosphor-icons/react"
import React from "react"
import { useTranslation } from "react-i18next"
import { MenuLinkItem } from "../menu-link-item"

export const ConfigurationManagementMenuItem = () => {
  const { t } = useTranslation()

  return (
    <MenuLinkItem icon={<Gear size={20} />} label={t("site.breadcrumb.configurationManagement")} to="/configuration" />
  )
}
