import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import { getAppCommandMenuSections } from '../hooks/appCommandCatalog'
import { createTranslator, translate, type AppLocale } from '../lib/i18n'
import { Button } from './ui/button'

type MenuItem =
  | { kind: 'separator' }
  | {
      kind: 'command'
      commandId: string
      label: string
      menuItemId: string
      shortcut?: string
    }
  | { kind: 'action'; action: () => void; label: string; shortcut?: string }

type MenuSection = {
  items: ReadonlyArray<MenuItem>
  label: string
}

const menuContentClass = 'z-50 min-w-[8rem] rounded-md border bg-popover p-1 text-popover-foreground shadow-md'
const menuItemClass = 'relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50'
const menuSubTriggerClass = 'flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[open]:bg-accent data-[open]:text-accent-foreground'
const menuShortcutClass = 'ml-auto text-xs tracking-widest text-muted-foreground'

function menuSections(locale: AppLocale): ReadonlyArray<MenuSection> {
  const t = createTranslator(locale)
  return [
    ...getAppCommandMenuSections(t),
    {
      label: t('menu.window'),
      items: [
        { kind: 'action', label: t('window.minimize'), action: () => void getCurrentWindow().minimize().catch(() => {}) },
        { kind: 'action', label: t('window.maximize'), action: () => void getCurrentWindow().toggleMaximize().catch(() => {}) },
        { kind: 'separator' },
        { kind: 'action', label: t('window.close'), action: () => void getCurrentWindow().close().catch(() => {}) },
      ],
    },
  ]
}

const MENU_SECTIONS: ReadonlyArray<MenuSection> = menuSections('en')

function getMenuSections(locale: AppLocale): ReadonlyArray<MenuSection> {
  if (locale === 'en') return MENU_SECTIONS
  return menuSections(locale)
}

function triggerMenuCommand(menuItemId: string): void {
  void invoke('trigger_menu_command', { id: menuItemId }).catch(() => {})
}

function menuSeparatorKey(section: MenuSection, item: MenuItem): string {
  const ordinal = section.items
    .slice(0, section.items.indexOf(item) + 1)
    .filter(candidate => candidate.kind === 'separator')
    .length
  return `${section.label}-separator-${ordinal}`
}

function MenuSectionItems({ section }: { section: MenuSection }) {
  return (
    <>
      {section.items.map((item) => {
        if (item.kind === 'separator') {
          return <MenuSeparator key={menuSeparatorKey(section, item)} />
        }

        if (item.kind === 'command') {
          return (
            <MenuItem
              key={item.menuItemId}
              value={item.menuItemId}
              className={menuItemClass}
              onSelect={() => triggerMenuCommand(item.menuItemId)}
            >
              <span>{item.label}</span>
              {item.shortcut && (
                <MenuShortcut className={menuShortcutClass}>{item.shortcut}</MenuShortcut>
              )}
            </MenuItem>
          )
        }

        return (
          <MenuItem
            key={`${section.label}-${item.label}`}
            value={`${section.label}-${item.label}`}
            className={menuItemClass}
            onSelect={item.action}
          >
            <span>{item.label}</span>
            {item.shortcut && <MenuShortcut className={menuShortcutClass}>{item.shortcut}</MenuShortcut>}
          </MenuItem>
        )
      })}
    </>
  )
}

function HamburgerIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <line x1="2" y1="4" x2="12" y2="4" />
      <line x1="2" y1="7" x2="12" y2="7" />
      <line x1="2" y1="10" x2="12" y2="10" />
    </svg>
  )
}

function AppMenuButton({ locale, sections }: { locale: AppLocale; sections: ReadonlyArray<MenuSection> }) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={translate(locale, 'menu.application')}
            className="h-full w-[38px] rounded-none text-foreground/70 hover:bg-foreground/10 hover:text-foreground"
            data-no-drag
          >
            <HamburgerIcon />
          </Button>
        }
      />
      <MenuContent align="start" sideOffset={0} className={`${menuContentClass} min-w-[200px]`}>
        {sections.map((section) => (
          <MenuSub key={section.label}>
            <MenuSubTrigger className={menuSubTriggerClass}>{section.label}</MenuSubTrigger>
            <MenuSubContent className={`${menuContentClass} min-w-[220px]`}>
              <MenuSectionItems section={section} />
            </MenuSubContent>
          </MenuSub>
        ))}
      </MenuContent>
    </Menu>
  )
}

function HorizontalMenuBar({ sections }: { sections: ReadonlyArray<MenuSection> }) {
  return (
    <div
      className="hidden h-full min-[760px]:flex"
      data-testid="desktop-horizontal-menu"
    >
      {sections.map((section) => (
        <Menu key={section.label} modal={false}>
          <MenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-full rounded-none px-3 text-[13px] font-normal text-foreground/75 hover:bg-foreground/10 hover:text-foreground"
                data-no-drag
              >
                {section.label}
              </Button>
            }
          />
          <MenuContent align="start" sideOffset={0} className={`${menuContentClass} min-w-[220px]`}>
            <MenuSectionItems section={section} />
          </MenuContent>
        </Menu>
      ))}
    </div>
  )
}

export function LinuxMenuButton({ locale = 'en' }: { locale?: AppLocale } = {}) {
  const sections = getMenuSections(locale)

  return (
    <>
      <div className="min-[760px]:hidden">
        <AppMenuButton locale={locale} sections={sections} />
      </div>
      <HorizontalMenuBar sections={sections} />
    </>
  )
}
