import { MagnifyingGlass, X } from '@phosphor-icons/react'
import { Tabs, TabsList, TabsTab } from '@ui-sdk/react/tabs'
import { Button } from '@/components/ui/button'
import { translate, type AppLocale } from '../lib/i18n'
import type { Tab } from '../hooks/useTabManagement'

interface NoteTabBarProps {
  tabs: Tab[]
  activeTabPath: string | null
  onSelectTab: (path: string) => void
  onCloseTab: (path: string) => void
  onReturnToSearch?: () => void
  returnToSearchLabel?: string
  locale?: AppLocale
}

export function NoteTabBar({ tabs, activeTabPath, onSelectTab, onCloseTab, onReturnToSearch, returnToSearchLabel, locale = 'en' }: NoteTabBarProps) {
  if (!activeTabPath || tabs.length === 0) return null

  return (
    <div className="note-tab-bar flex h-11 min-w-0 shrink-0 items-center border-b border-border/60 bg-[var(--surface-editor)]" data-testid="note-tab-bar">
      <Tabs
        value={activeTabPath}
        onValueChange={(value) => {
          if (value) onSelectTab(value)
        }}
      >
        <TabsList
          aria-label={translate(locale, 'tabs.openNotes')}
          className="flex h-11 min-w-0 max-w-[min(72vw,960px)] items-stretch overflow-x-auto"
        >
          {tabs.map((tab) => (
            <TabsTab
              key={tab.entry.path}
              value={tab.entry.path}
              className="group relative flex h-11 max-w-56 shrink-0 items-center gap-1.5 px-4 text-[13px] font-medium text-muted-foreground after:absolute after:inset-x-4 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent hover:text-foreground data-[selected]:text-foreground data-[selected]:font-semibold data-[selected]:after:bg-[var(--accent-blue)]"
              title={tab.entry.title}
            >
              <span className="truncate">{tab.entry.title}</span>
            </TabsTab>
          ))}
        </TabsList>
      </Tabs>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {onReturnToSearch && returnToSearchLabel ? (
          <Button
            variant="ghost"
            size="xs"
            className="shrink-0 gap-1.5 text-muted-foreground hover:text-foreground"
            onClick={onReturnToSearch}
          >
            <MagnifyingGlass size={13} />
            <span className="hidden sm:inline">{returnToSearchLabel}</span>
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon-xs"
          className="shrink-0 text-muted-foreground hover:text-foreground"
          aria-label={translate(locale, 'tabs.close')}
          title={translate(locale, 'tabs.close')}
          onClick={() => onCloseTab(activeTabPath)}
        >
          <X size={14} />
        </Button>
      </div>
    </div>
  )
}
