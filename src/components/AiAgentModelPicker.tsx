import { CaretDown, Check } from '@phosphor-icons/react'
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../lib/i18n'
import type { AiAgentId } from '../lib/aiAgents'
import { modelOptionsForAgent, type AiAgentModelCatalog, type AiAgentModelOption } from '../lib/aiAgentModels'
import type { AiTarget } from '../lib/aiTargets'
import type { AiWorkspaceTargetGroups } from './aiWorkspaceTargetGroups'
import { AiAgentIcon } from './AiAgentIcon'

interface AiTargetModelChoice {
  agentId: AiAgentId | null
  modelId: string | null
  target: AiTarget
  value: string
}

interface AiTargetModelPickerProps {
  catalog: AiAgentModelCatalog
  catalogReady: boolean
  disabled: boolean
  groups: AiWorkspaceTargetGroups
  locale: AppLocale
  modelOptions: AiAgentModelOption[]
  onSelectAgentModel: (agentId: AiAgentId, modelId: string) => void
  onSelectTarget: (targetId: string) => void
  selectedModelId: string
  selectedTarget: AiTarget
  side: 'bottom' | 'top'
}

interface SelectedModelPresentation {
  accessibleLabel: string
  label: string
}

type AgentTarget = Extract<AiTarget, { kind: 'agent' }>

const MENU_CONTENT_CLASS =
  'z-50 max-h-(--available-height) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md transition-opacity data-[starting-style]:opacity-0 data-[ending-style]:opacity-0'
const RADIO_ITEM_CLASS =
  "relative flex cursor-default select-none items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
const INDICATOR_CLASS = 'pointer-events-none absolute left-2 flex size-3.5 items-center justify-center'

function RadioCheckIndicator() {
  return (
    <MenuItemIndicator className={INDICATOR_CLASS}>
      <Check className="size-3.5" aria-hidden="true" />
    </MenuItemIndicator>
  )
}

function choiceValue(targetId: string, modelId: string | null): string {
  return JSON.stringify([targetId, modelId])
}

function targetModelChoices(
  groups: AiWorkspaceTargetGroups,
  catalog: AiAgentModelCatalog,
  defaultLabel: string,
): AiTargetModelChoice[] {
  const agentChoices = groups.localAgents.flatMap((target) => {
    return modelOptionsForAgent(target.agent, catalog[target.agent] ?? [], defaultLabel).map((model) => ({
      agentId: target.agent,
      modelId: model.id,
      target,
      value: choiceValue(target.id, model.id),
    }))
  })
  const modelChoices = [...groups.localModels, ...groups.apiModels].map((target) => ({
    agentId: null,
    modelId: null,
    target,
    value: choiceValue(target.id, null),
  }))
  return [...agentChoices, ...modelChoices]
}

function DirectTargetGroup({
  label,
  name,
  targets,
  value,
  onValueChange,
}: {
  label: string
  name: string
  targets: AiTarget[]
  value: string
  onValueChange: (value: string) => void
}) {
  if (targets.length === 0) return null
  return (
    <MenuRadioGroup name={name} value={value} onValueChange={onValueChange}>
      <MenuGroupLabel>{label}</MenuGroupLabel>
      {targets.map((target) => (
        <MenuRadioItem
          key={target.id}
          className={RADIO_ITEM_CLASS}
          value={choiceValue(target.id, null)}
          aria-label={target.label}
        >
          <RadioCheckIndicator />
          <span className="truncate" title={target.label}>
            {target.label}
          </span>
        </MenuRadioItem>
      ))}
    </MenuRadioGroup>
  )
}

function selectedModelPresentation(
  locale: AppLocale,
  modelOptions: AiAgentModelOption[],
  selectedModelId: string,
  selectedTarget: AiTarget,
): SelectedModelPresentation {
  if (selectedTarget.kind !== 'agent') {
    return directTargetPresentation(locale, selectedTarget)
  }
  return agentTargetPresentation(locale, modelOptions, selectedModelId, selectedTarget)
}

function directTargetPresentation(locale: AppLocale, target: AiTarget): SelectedModelPresentation {
  return {
    accessibleLabel: `${translate(locale, 'ai.workspace.targetLabel')}: ${target.label}`,
    label: target.shortLabel,
  }
}

function agentTargetPresentation(
  locale: AppLocale,
  modelOptions: AiAgentModelOption[],
  selectedModelId: string,
  selectedTarget: AgentTarget,
): SelectedModelPresentation {
  const selectedModel = modelOptions.find((option) => option.id === selectedModelId)
  const modelLabel = selectedModel?.label ?? translate(locale, 'ai.workspace.modelDefault')
  return {
    accessibleLabel: `${translate(locale, 'ai.workspace.targetLabel')}: ${selectedTarget.label}, ${translate(locale, 'ai.workspace.modelLabel')}: ${modelLabel}`,
    label: selectedModelId ? (selectedModel?.label ?? selectedTarget.shortLabel) : selectedTarget.shortLabel,
  }
}

function isAgentTarget(target: AiTarget): target is AgentTarget {
  return target.kind === 'agent'
}

function AiTargetModelTrigger({
  busy,
  disabled,
  presentation,
  selectedTarget,
}: {
  busy: boolean
  disabled: boolean
  presentation: SelectedModelPresentation
  selectedTarget: AiTarget
}) {
  return (
    <MenuTrigger
      aria-label={presentation.accessibleLabel}
      render={
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="min-w-0 max-w-full flex-1 !flex-none justify-start gap-1.5 rounded-full px-2 text-[12px] text-muted-foreground hover:text-foreground"
          disabled={disabled}
          aria-busy={busy}
          title={presentation.accessibleLabel}
          data-testid="ai-workspace-target-trigger"
        >
          {selectedTarget.kind === 'agent' ? <AiAgentIcon agent={selectedTarget.agent} size={14} /> : null}
          <span className="truncate">{presentation.label}</span>
          <CaretDown size={12} className="shrink-0" />
        </Button>
      }
    />
  )
}

function AgentTargetGroup({
  catalog,
  defaultLabel,
  index,
  target,
  value,
  onValueChange,
}: {
  catalog: AiAgentModelCatalog
  defaultLabel: string
  index: number
  target: AgentTarget
  value: string
  onValueChange: (value: string) => void
}) {
  return (
    <MenuGroup key={target.id}>
      {index > 0 && <MenuSeparator />}
      <MenuRadioGroup name={target.id} value={value} onValueChange={onValueChange}>
        <MenuGroupLabel className="flex items-center gap-2">
          <AiAgentIcon agent={target.agent} size={16} />
          {target.label}
        </MenuGroupLabel>
        {modelOptionsForAgent(target.agent, catalog[target.agent] ?? [], defaultLabel).map((model) => (
          <MenuRadioItem
            key={choiceValue(target.id, model.id)}
            className={RADIO_ITEM_CLASS}
            value={choiceValue(target.id, model.id)}
            aria-label={`${target.label}, ${model.label}`}
          >
            <RadioCheckIndicator />
            <span className="truncate" title={model.label}>
              {model.label}
            </span>
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </MenuGroup>
  )
}

function AgentTargetGroups({ catalog, defaultLabel, targets, value, onValueChange }: {
  catalog: AiAgentModelCatalog
  defaultLabel: string
  targets: AiTarget[]
  value: string
  onValueChange: (value: string) => void
}) {
  return targets.filter(isAgentTarget).map((target, index) => (
    <AgentTargetGroup key={target.id} {...{ catalog, defaultLabel, index, target, value, onValueChange }} />
  ))
}

function selectTargetModelChoice({
  choices,
  onSelectAgentModel,
  onSelectTarget,
  selectedTargetId,
  value,
}: {
  choices: AiTargetModelChoice[]
  onSelectAgentModel: (agentId: AiAgentId, modelId: string) => void
  onSelectTarget: (targetId: string) => void
  selectedTargetId: string
  value: string
}) {
  const choice = choices.find((candidate) => candidate.value === value)
  if (!choice) return
  if (choice.agentId !== null && choice.modelId !== null) {
    if (choice.target.id !== selectedTargetId) onSelectTarget(choice.target.id)
    onSelectAgentModel(choice.agentId, choice.modelId)
    return
  }
  onSelectTarget(choice.target.id)
}

function selectedChoiceValue(selectedTarget: AiTarget, selectedModelId: string): string {
  const modelId = selectedTarget.kind === 'agent' ? selectedModelId : null
  return choiceValue(selectedTarget.id, modelId)
}

export function AiTargetModelPicker(options: AiTargetModelPickerProps) {
  const {
    catalog,
    catalogReady,
    disabled,
    groups,
    locale,
    modelOptions,
    onSelectAgentModel,
    onSelectTarget,
    selectedModelId,
    selectedTarget,
    side,
  } = options
  const defaultLabel = translate(locale, 'ai.workspace.modelDefault')
  const choices = targetModelChoices(groups, catalog, defaultLabel)
  const presentation = selectedModelPresentation(locale, modelOptions, selectedModelId, selectedTarget)
  const selectedValue = selectedChoiceValue(selectedTarget, selectedModelId)
  const handleChange = (value: string) => {
    selectTargetModelChoice({
    choices,
    onSelectAgentModel,
    onSelectTarget,
    selectedTargetId: selectedTarget.id,
    value,
  })
  }

  return (
    <Menu>
      <AiTargetModelTrigger
        busy={!catalogReady}
        disabled={disabled || choices.length === 0}
        presentation={presentation}
        selectedTarget={selectedTarget}
      />
      <MenuContent
        align="start"
        side={side}
        className={cn(MENU_CONTENT_CLASS, 'max-w-[min(340px,var(--available-width))] min-w-[220px]')}
      >
        <AgentTargetGroups
          catalog={catalog}
          defaultLabel={defaultLabel}
          targets={groups.localAgents}
          value={selectedValue}
          onValueChange={handleChange}
        />
        {groups.localAgents.length > 0 && (groups.localModels.length > 0 || groups.apiModels.length > 0) && (
          <MenuSeparator />
        )}
        <DirectTargetGroup
          key="local-models"
          label={translate(locale, 'ai.workspace.targetLocalModels')}
          name="local-models"
          targets={groups.localModels}
          value={selectedValue}
          onValueChange={handleChange}
        />
        {groups.localModels.length > 0 && groups.apiModels.length > 0 && <MenuSeparator />}
        <DirectTargetGroup
          key="api-models"
          label={translate(locale, 'ai.workspace.targetApiModels')}
          name="api-models"
          targets={groups.apiModels}
          value={selectedValue}
          onValueChange={handleChange}
        />
      </MenuContent>
    </Menu>
  )
}
