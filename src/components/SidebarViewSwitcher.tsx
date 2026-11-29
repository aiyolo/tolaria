import { FolderSimple, MagnifyingGlass, Tag } from '@phosphor-icons/react'
import { Toggle, ToggleGroup, ToggleIcon } from '@ui-sdk/react/toggle'
import { translate, type AppLocale } from '../lib/i18n'
import type { SidebarView } from '../utils/sidebarViewEvents'

type SidebarViewSwitcherProps = {
  view: SidebarView
  onViewChange: (view: SidebarView) => void
  locale: AppLocale
}

const VIEWS = [
  { value: 'search', label: 'sidebar.view.search', Icon: MagnifyingGlass },
  { value: 'files', label: 'sidebar.view.files', Icon: FolderSimple },
  { value: 'tags', label: 'inspector.properties.valueKind.list', Icon: Tag },
] as const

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
      className="sidebar-view-switcher"
      data-no-drag
    >
      {VIEWS.map(({ value, label, Icon }) => (
        <Toggle key={value} value={value} title={translate(locale, label)}>
          <ToggleIcon><Icon size={16} aria-hidden="true" /></ToggleIcon>
          <span>{translate(locale, label)}</span>
        </Toggle>
      ))}
    </ToggleGroup>
  )
}
