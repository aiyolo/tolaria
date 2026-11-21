import { FolderSimple, MagnifyingGlass, Tag } from '@phosphor-icons/react'
import { Toggle, ToggleGroup, ToggleIcon } from '@ui-sdk/react/toggle'
import { translate, type AppLocale } from '../lib/i18n'
import type { SidebarView } from '../utils/sidebarViewEvents'

type SidebarViewSwitcherProps = {
  view: SidebarView
  onViewChange: (view: SidebarView) => void
  locale: AppLocale
}

const TOGGLE_CLASS = 'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-none border-0 bg-transparent p-0 text-muted-foreground shadow-none hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[pressed]:text-foreground before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-transparent data-[pressed]:before:bg-foreground'

export function SidebarViewSwitcher({ view, onViewChange, locale }: SidebarViewSwitcherProps) {
  return (
    <ToggleGroup
      value={[view]}
      onValueChange={(value) => {
        const next = value[0]
        if (next === 'files' || next === 'search' || next === 'tags') onViewChange(next)
      }}
      aria-label={translate(locale, 'sidebar.view.switcher')}
      deselectable={false}
      orientation="vertical"
      className="flex w-11 shrink-0 flex-col items-center gap-0"
      data-no-drag
    >
      <Toggle value="files" aria-label={translate(locale, 'sidebar.view.files')} title={translate(locale, 'sidebar.view.files')} className={TOGGLE_CLASS}>
        <ToggleIcon><FolderSimple size={20} weight="regular" /></ToggleIcon>
      </Toggle>
      <Toggle value="tags" aria-label={translate(locale, 'inspector.properties.valueKind.list')} title={translate(locale, 'inspector.properties.valueKind.list')} className={TOGGLE_CLASS}>
        <ToggleIcon><Tag size={20} weight="regular" /></ToggleIcon>
      </Toggle>
      <Toggle value="search" aria-label={translate(locale, 'sidebar.view.search')} title={translate(locale, 'sidebar.view.search')} className={TOGGLE_CLASS}>
        <ToggleIcon><MagnifyingGlass size={20} weight="regular" /></ToggleIcon>
      </Toggle>
    </ToggleGroup>
  )
}
