import { FolderSimple, MagnifyingGlass, Tag } from '@phosphor-icons/react'
import { Toggle, ToggleGroup, ToggleIcon } from '@ui-sdk/react/toggle'
import { translate, type AppLocale } from '../lib/i18n'
import type { SidebarView } from '../utils/sidebarViewEvents'

type SidebarViewSwitcherProps = {
  view: SidebarView
  onViewChange: (view: SidebarView) => void
  locale: AppLocale
  orientation?: 'vertical' | 'horizontal'
}

const TOGGLE_CLASS = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-none border-0 bg-transparent p-0 text-muted-foreground shadow-none hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[pressed]:text-foreground before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-transparent data-[pressed]:before:bg-foreground'

const TOGGLE_CLASS_H = 'relative flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-0 bg-transparent p-0 text-muted-foreground shadow-none hover:bg-foreground/8 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[pressed]:bg-[var(--accent-blue-light)] data-[pressed]:text-[var(--accent-blue)]'

export function SidebarViewSwitcher({ view, onViewChange, locale, orientation = 'vertical' }: SidebarViewSwitcherProps) {
  const horizontal = orientation === 'horizontal'
  const toggleClass = horizontal ? TOGGLE_CLASS_H : TOGGLE_CLASS
  const iconSize = horizontal ? 18 : 20
  return (
    <ToggleGroup
      value={[view]}
      onValueChange={(value) => {
        const next = value[0]
        if (next === 'files' || next === 'search' || next === 'tags') onViewChange(next)
      }}
      aria-label={translate(locale, 'sidebar.view.switcher')}
      deselectable={false}
      orientation={orientation}
      className={horizontal
        ? 'flex shrink-0 flex-row items-center gap-0.5'
        : 'flex w-11 shrink-0 flex-col items-center gap-0'}
      data-no-drag
    >
      <Toggle value="files" aria-label={translate(locale, 'sidebar.view.files')} title={translate(locale, 'sidebar.view.files')} className={toggleClass}>
        <ToggleIcon><FolderSimple size={iconSize} weight="regular" /></ToggleIcon>
      </Toggle>
      <Toggle value="tags" aria-label={translate(locale, 'inspector.properties.valueKind.list')} title={translate(locale, 'inspector.properties.valueKind.list')} className={toggleClass}>
        <ToggleIcon><Tag size={iconSize} weight="regular" /></ToggleIcon>
      </Toggle>
      <Toggle value="search" aria-label={translate(locale, 'sidebar.view.search')} title={translate(locale, 'sidebar.view.search')} className={toggleClass}>
        <ToggleIcon><MagnifyingGlass size={iconSize} weight="regular" /></ToggleIcon>
      </Toggle>
    </ToggleGroup>
  )
}
