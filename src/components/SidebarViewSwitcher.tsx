import { FolderSimple, MagnifyingGlass, Tag } from '@phosphor-icons/react'
import { Toggle, ToggleGroup, ToggleIcon } from '@ui-sdk/react/toggle'
import { translate, type AppLocale } from '../lib/i18n'
import type { SidebarView } from '../utils/sidebarViewEvents'

type SidebarViewSwitcherProps = {
  view: SidebarView
  onViewChange: (view: SidebarView) => void
  locale: AppLocale
}

const TOGGLE_CLASS = 'h-7 w-7 rounded-md text-muted-foreground hover:bg-foreground/10 hover:text-foreground data-[pressed]:bg-foreground/10 data-[pressed]:text-foreground'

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
      className="flex items-center gap-0.5"
      data-no-drag
    >
      <Toggle value="files" aria-label={translate(locale, 'sidebar.view.files')} className={TOGGLE_CLASS}>
        <ToggleIcon><FolderSimple size={16} weight="regular" /></ToggleIcon>
      </Toggle>
      <Toggle value="tags" aria-label={translate(locale, 'inspector.properties.valueKind.list')} title={translate(locale, 'inspector.properties.valueKind.list')} className={TOGGLE_CLASS}>
        <ToggleIcon><Tag size={16} weight="regular" /></ToggleIcon>
      </Toggle>
      <Toggle value="search" aria-label={translate(locale, 'sidebar.view.search')} className={TOGGLE_CLASS}>
        <ToggleIcon><MagnifyingGlass size={16} weight="regular" /></ToggleIcon>
      </Toggle>
    </ToggleGroup>
  )
}
