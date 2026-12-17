import {
  Button,
  ButtonProps,
  Drawer,
  DrawerCloseButton,
  DrawerContent,
  DrawerOverlay,
  Tooltip,
  useDisclosure,
} from "@chakra-ui/react"
import { Plus } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React, { Ref, useRef } from "react"
import { useTranslation } from "react-i18next"
import { useEphemeralMstModel } from "../../../hooks/use-ephemeral-mst-model"
import { IRequirementBlock } from "../../../models/requirement-block"
import { RequirementBlockPickerSearchModel } from "../../../models/requirement-block-picker-search"
import { RequirementBlocksTable } from "./requirement-blocks-table"

interface IProps {
  defaultButtonProps?: Partial<ButtonProps>
  renderTriggerButton?: (props: ButtonProps & { ref: Ref<HTMLElement> }) => JSX.Element
  onUse?: (requirementBlock: IRequirementBlock, closeDrawer?: () => void) => void
  disabledUseForBlockIds?: Set<string>
  disabledReason?: string
}

export const RequirementsLibraryDrawer = observer(function RequirementsLibraryDrawer({
  defaultButtonProps,
  renderTriggerButton,
  onUse,
  disabledUseForBlockIds,
  disabledReason,
}: IProps) {
  const { t } = useTranslation()
  const { isOpen, onOpen, onClose } = useDisclosure()
  const btnRef = useRef<HTMLButtonElement>()
  const pickerSearch = useEphemeralMstModel(RequirementBlockPickerSearchModel)

  return (
    <>
      {renderTriggerButton?.({ onClick: onOpen, ref: btnRef }) ?? (
        <Button
          leftIcon={<Plus size={12} />}
          variant={"primary"}
          onClick={onOpen}
          aria-label={"add requirement to template"}
          {...defaultButtonProps}
        >
          {t("requirementTemplate.edit.addRequirementButton")}
        </Button>
      )}
      <Drawer id="add-requirement-drawer" isOpen={isOpen} onClose={onClose} finalFocusRef={btnRef} placement={"right"}>
        <DrawerOverlay />
        <DrawerContent
          display={"flex"}
          flexDir={"column"}
          maxW={"container.lg"}
          overflow="hidden"
          p={8}
          // Slide sets top/bottom inline, so style props lose. Keep the panel in the
          // visible area under the nav instead of stretching past the viewport.
          sx={{
            top: "var(--app-navbar-offset) !important",
            bottom: "auto !important",
            height: "calc(100vh - var(--app-navbar-offset)) !important",
            transition: "top var(--app-navbar-transition), height var(--app-navbar-transition)",
          }}
        >
          <DrawerCloseButton fontSize={"xs"} top={2} />
          {isOpen && (
            <RequirementBlocksTable
              searchModel={pickerSearch}
              flex={1}
              minH={0}
              overflow="hidden"
              p={0}
              renderActionButton={({ requirementBlock }) => {
                const isDisabled = disabledUseForBlockIds.has(requirementBlock.id)
                const shouldShowDisabledReason = isDisabled && disabledReason

                const buttonProps = {
                  size: "sm",
                  variant: "primary",
                  onClick: () => onUse(requirementBlock, onClose),
                  isDisabled,
                  children: t("ui.use"),
                }

                return shouldShowDisabledReason ? (
                  <Tooltip label={disabledReason}>
                    <Button {...buttonProps} />
                  </Tooltip>
                ) : (
                  <Button {...buttonProps} />
                )
              }}
            />
          )}
        </DrawerContent>
      </Drawer>
    </>
  )
})
