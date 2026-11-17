import { Circle, Columns } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Menu,
  MenuContent,
  MenuGroupLabel,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import type { CollectionPresentationType } from '../../collections/collectionTypes'
import { getCollectionLayout, getCollectionLayouts } from '../../collections/layoutRegistry'
import { type AppLocale, translate } from '../../lib/i18n'

const HEADER_MENU_CONTENT_CLASS =
  'z-50 min-w-40 max-h-(--available-height) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 transition-opacity'
const HEADER_MENU_LABEL_CLASS = 'px-2 py-1.5 text-xs font-medium text-muted-foreground'
const HEADER_MENU_RADIO_ITEM_CLASS =
  "relative flex cursor-default select-none items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
const HEADER_MENU_INDICATOR_CLASS = 'pointer-events-none absolute left-2 flex size-3.5 items-center justify-center'

interface HeaderMenuProps {
  label: string
  triggerClassName?: string
  testId: string
  icon: ReactNode
  value: string
  onValueChange: (value: string) => void
  children: ReactNode
}

function HeaderRadioMenu({ label, triggerClassName, testId, icon, value, onValueChange, children }: HeaderMenuProps) {
  return (
    // Non-modal like the Linux menu bar: the modal scroll lock shifts the whole WebKitGTK window while open.
    <Menu modal={false} container={document.body}>
      <MenuTrigger
        aria-label={label}
        title={label}
        data-testid={testId}
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={cn(triggerClassName, 'data-[open]:!bg-transparent data-[open]:!text-foreground')}
          >
            {icon}
          </Button>
        }
      />
      <MenuContent align="end" sideOffset={4} className={HEADER_MENU_CONTENT_CLASS}>
        <MenuRadioGroup value={value} onValueChange={(nextValue) => onValueChange(nextValue)}>
          {children}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  )
}

export interface LayoutMenuProps {
  layout: CollectionPresentationType
  locale: AppLocale
  triggerClassName?: string
  onChange: (layout: CollectionPresentationType) => void
}

export function LayoutMenu({ layout, locale, triggerClassName, onChange }: LayoutMenuProps) {
  const current = getCollectionLayout(layout)
  const CurrentIcon = current.icon
  return (
    <HeaderRadioMenu
      label={translate(locale, 'layout.current', { layout: translate(locale, current.labelKey) })}
      triggerClassName={triggerClassName}
      testId="layout-menu-button"
      icon={<CurrentIcon size={16} />}
      value={layout}
      onValueChange={(value) => onChange(getCollectionLayout(value as CollectionPresentationType).type)}
    >
      <MenuGroupLabel className={HEADER_MENU_LABEL_CLASS}>{translate(locale, 'layout.label')}</MenuGroupLabel>
      {getCollectionLayouts().map(({ type, labelKey, icon: Icon }) => (
        <MenuRadioItem key={type} value={type} data-testid={`layout-option-${type}`} className={HEADER_MENU_RADIO_ITEM_CLASS}>
          <MenuItemIndicator className={HEADER_MENU_INDICATOR_CLASS}>
            <Circle size={8} weight="fill" aria-hidden="true" />
          </MenuItemIndicator>
          <Icon size={14} />
          {translate(locale, labelKey)}
        </MenuRadioItem>
      ))}
    </HeaderRadioMenu>
  )
}

export interface GroupByMenuProps {
  groupBy: string
  groups: string[]
  locale: AppLocale
  triggerClassName?: string
  onChange: (property: string) => void
}

export function GroupByMenu({ groupBy, groups, locale, triggerClassName, onChange }: GroupByMenuProps) {
  const options = groups.includes(groupBy) ? groups : [groupBy, ...groups]
  return (
    <HeaderRadioMenu
      label={translate(locale, 'layout.groupByProperty', { property: groupBy })}
      triggerClassName={triggerClassName}
      testId="group-by-menu-button"
      icon={<Columns size={16} />}
      value={groupBy}
      onValueChange={onChange}
    >
      <MenuGroupLabel className={HEADER_MENU_LABEL_CLASS}>{translate(locale, 'layout.groupBy')}</MenuGroupLabel>
      {options.map((property) => (
        <MenuRadioItem key={property} value={property} data-testid={`group-by-option-${property}`} className={HEADER_MENU_RADIO_ITEM_CLASS}>
          <MenuItemIndicator className={HEADER_MENU_INDICATOR_CLASS}>
            <Circle size={8} weight="fill" aria-hidden="true" />
          </MenuItemIndicator>
          {property}
        </MenuRadioItem>
      ))}
    </HeaderRadioMenu>
  )
}

export interface CollectionLayoutHeaderControlsProps {
  layout: CollectionPresentationType
  groupBy: string
  groups: string[]
  locale: AppLocale
  triggerClassName?: string
  onLayoutChange: (layout: CollectionPresentationType) => void
  onGroupByChange: (property: string) => void
}

export function CollectionLayoutHeaderControls(props: CollectionLayoutHeaderControlsProps) {
  const { layout, groupBy, groups, locale, triggerClassName, onLayoutChange, onGroupByChange } = props
  const showGroupBy = getCollectionLayout(layout).controls.includes('groupBy')
  return (
    <>
      <LayoutMenu layout={layout} locale={locale} triggerClassName={triggerClassName} onChange={onLayoutChange} />
      {showGroupBy && <GroupByMenu groupBy={groupBy} groups={groups} locale={locale} triggerClassName={triggerClassName} onChange={onGroupByChange} />}
    </>
  )
}
