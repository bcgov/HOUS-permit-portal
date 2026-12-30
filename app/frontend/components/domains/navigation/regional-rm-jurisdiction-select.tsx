import {
  Box,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Portal,
  Text,
  VStack,
  useDisclosure,
} from "@chakra-ui/react"
import { CaretDown, MagnifyingGlass } from "@phosphor-icons/react"
import { observer } from "mobx-react-lite"
import React from "react"
import { useTranslation } from "react-i18next"
import { generatePath, useLocation, useNavigate } from "react-router-dom"
import { ControlProps, components } from "react-select"
import { IJurisdiction } from "../../../models/jurisdiction"
import { useMst } from "../../../setup/root"
import { IOption } from "../../../types/types"
import { ConditionalTooltip } from "../../shared/conditional-tooltip"
import { JurisdictionSelect } from "../../shared/select/selectors/jurisdiction-select"
import { configurationTarget } from "./jurisdiction-paths"

export const RegionalRMJurisdictionSelect = observer(function RegionalRMJurisdictionSelect() {
  const { userStore, uiStore, sandboxStore } = useMst()
  const { currentUser } = userStore
  const { isSandboxActive } = sandboxStore
  const { onOpen, onClose, isOpen } = useDisclosure()
  const { t } = useTranslation()
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()

  return (
    <Popover isOpen={isOpen} onOpen={onOpen} onClose={onClose} placement="bottom-end">
      <PopoverTrigger>
        <ConditionalTooltip
          showTooltip={isSandboxActive}
          message={t("sandbox.disableJurisdictionSwitchTooltip")}
          tooltipProps={{ placement: "bottom-end", openDelay: 200 }}
        >
          <Button
            rightIcon={<CaretDown />}
            variant="outline"
            fontWeight="bold"
            size="xs"
            bg={isOpen ? "semantic.warning" : "semantic.warningLight"}
            borderColor="semantic.warning"
            _hover={{ bg: "semantic.warning" }}
            isDisabled={isSandboxActive}
          >
            {currentUser.jurisdiction.qualifiedName}
          </Button>
        </ConditionalTooltip>
      </PopoverTrigger>
      <Portal>
        <PopoverContent shadow="none">
          <JurisdictionSelect
            onChange={(val) => {
              onClose()
              const next = currentUser.jurisdictions.find((j) => j.id === val?.id)
              if (isSandboxActive || !next || next === currentUser.jurisdiction) return
              if (uiStore.jurisdictionInfoDirty && !window.confirm(t("jurisdiction.discardAboutPageChanges"))) return

              const target = configurationTarget(pathname)
              const active = currentUser.jurisdiction
              uiStore.setCurrentlySelectedJurisdictionId(next.id)
              // Follow an intentional switch, but never rewrite an incoming targeted link.
              if (target && [active.id, active.slug].includes(target.params.jurisdictionId)) {
                const path = generatePath(target.pattern.path, {
                  jurisdictionId: next.slug || next.id,
                  "*": target.pathnameBase.endsWith("/api-settings") ? "" : target.params["*"],
                })
                navigate({ pathname: path, search, hash }, { replace: true })
              }
            }}
            selectedOption={{
              label: currentUser.jurisdiction.qualifiedName,
              value: currentUser.jurisdiction,
            }}
            stylesToMerge={{
              control: {
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                borderBottomWidth: 0,
                borderColor: "var(--chakra-colors-border-base)",
                boxShadow: "none",
                //@ts-ignore
                "&:hover": {
                  border: "1px solid var(--chakra-colors-border-base)",
                },
                gap: "var(--chakra-space-1)",
              },
              input: { margin: 0 },
              menu: {
                margin: 0,
                borderTopLeftRadius: 0,
                borderTopRightRadius: 0,
                boxShadow: "none",
                borderWidth: 1,
                borderTopWidth: 0,
                borderColor: "var(--chakra-colors-border-base)",
              },
              valueContainer: {
                paddingInlineStart: 0,
                paddingInlineEnd: 0,
                padding: 0,
              },
            }}
            components={{ Control: Control as any }}
            filters={{ userId: currentUser.id }}
            isClearable={false}
            placeholder={null}
            controlShouldRenderValue={false}
            closeMenuOnSelect={false}
            menuIsOpen={true}
          />
        </PopoverContent>
      </Portal>
    </Popover>
  )
})

const Control = ({ children, ...props }: ControlProps<IOption<IJurisdiction>>) => {
  const { t } = useTranslation()
  return (
    <>
      <components.Control {...props}>
        <MagnifyingGlass color="greys.grey01" size={"14px"} />
        {children}
      </components.Control>
      <Box w="full" borderLeftWidth={1} borderRightWidth={1} borderColor="border.base">
        <VStack borderTopWidth={1} borderBottomWidth={1} borderColor="border.light" py={1} w="full" bg="greys.grey03">
          <Text color="text.secondary" textTransform="uppercase" fontWeight="bold" fontSize="xs">
            {t("jurisdiction.view")}
          </Text>
        </VStack>
      </Box>
    </>
  )
}
