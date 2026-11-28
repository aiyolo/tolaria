import { type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, SidebarSimple } from '@phosphor-icons/react'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { APP_COMMAND_EVENT_NAME } from '../hooks/appCommandDispatcher'
import { useDragRegion } from '../hooks/useDragRegion'
import { resolveEffectiveLocale, translate, type AppLocale } from '../lib/i18n'
import { shouldUseCustomWindowChrome } from '../utils/platform'
import { cleanupTauriEventListener } from '../utils/tauriEventCleanup'
import { useEffect, useState } from 'react'
import { Button } from './ui/button'
import { SidebarViewSwitcher } from './SidebarViewSwitcher'
import type { SidebarView } from '../utils/sidebarViewEvents'

/**
 * CommandBar — the original window-spanning top rail.
 *
 * Layout: [brand mark] [nav cluster] [grow: center search] [actions] [window controls]
 * The whole bar is a window drag region except its interactive clusters
 * (`data-no-drag`), and the pane divider follows the sidebar edge so the bar
 * reads as one continuous surface over both columns.
 */
export const COMMAND_BAR_HEIGHT = 44

type CommandBarProps = {
  /** Locale for window control labels. */
  locale?: AppLocale
  /** Current sidebar view, shown as a horizontal segmented control. */
  view?: SidebarView
  /** Switch the sidebar view (files / tags / search). */
  onViewChange?: (view: SidebarView) => void
}

export function CommandBar({ locale: localeOverride, view, onViewChange }: CommandBarProps) {
  const customChromeEnabled = shouldUseCustomWindowChrome()
  const [documentLocale, setDocumentLocale] = useState(readDocumentLocale)
  const locale = localeOverride ?? documentLocale
  const { dragRegionRef } = useDragRegion<HTMLDivElement>()
  const maximized = useWindowMaximizedState(customChromeEnabled)

  useEffect(() => {
    if (localeOverride || !customChromeEnabled || typeof document === 'undefined') return
    const syncLocale = () => setDocumentLocale(readDocumentLocale())
    syncLocale()
    const observer = new MutationObserver(syncLocale)
    observer.observe(document.documentElement, { attributeFilter: ['lang'], attributes: true })
    return () => observer.disconnect()
  }, [customChromeEnabled, localeOverride])

  if (!customChromeEnabled) return null

  const appWindow = getCurrentWindow()

  return (
    <div
      ref={dragRegionRef}
      className="command-bar"
      data-testid="command-bar"
      style={{ height: COMMAND_BAR_HEIGHT }}
    >
      <BrandMark />
      <NavCluster locale={locale} />
      {view && onViewChange && (
        <div className="command-bar__views" data-no-drag>
          <SidebarViewSwitcher view={view} onViewChange={onViewChange} locale={locale} orientation="horizontal" />
        </div>
      )}
      <div className="command-bar__spacer" />
      <ActionCluster locale={locale} />
      <WindowControls appWindow={appWindow} locale={locale} maximized={maximized} />
    </div>
  )
}

/** The app mark: a small square glyph that doubles as the sidebar toggle. */
function BrandMark() {
  return (
    <div className="command-bar__brand" data-no-drag>
      <span aria-hidden="true" className="command-bar__brand-glyph" />
    </div>
  )
}

function NavCluster({ locale }: { locale: AppLocale }) {
  const state = useChromeState()
  return (
    <div className="command-bar__nav" data-no-drag>
      <CommandBarIconButton
        label={translate(locale, state.sidebarVisible ? 'sidebar.action.collapse' : 'sidebar.action.expand')}
        onClick={() => dispatchCommand(state.sidebarVisible ? 'view-editor-only' : 'view-all')}
      >
        <SidebarSimple size={16} weight="regular" />
      </CommandBarIconButton>
      <CommandBarIconButton
        label={translate(locale, 'command.navigation.goBack')}
        disabled={!state.canGoBack}
        onClick={() => dispatchCommand('view-go-back')}
      >
        <ArrowLeft size={16} weight="regular" />
      </CommandBarIconButton>
      <CommandBarIconButton
        label={translate(locale, 'command.navigation.goForward')}
        disabled={!state.canGoForward}
        onClick={() => dispatchCommand('view-go-forward')}
      >
        <ArrowRight size={16} weight="regular" />
      </CommandBarIconButton>
    </div>
  )
}

function ActionCluster({ locale }: { locale: AppLocale }) {
  return (
    <div className="command-bar__actions" data-no-drag>
      <CommandBarIconButton
        label={translate(locale, 'command.note.newNote')}
        onClick={() => dispatchCommand('file-new-note')}
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
          <path d="M7 2.5v9M2.5 7h9" />
        </svg>
      </CommandBarIconButton>
      <CommandBarIconButton
        label={translate(locale, 'menu.view.commandPalette')}
        onClick={() => dispatchCommand('view-command-palette')}
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
          <path d="M4.5 3.5 2 7l2.5 3.5M9.5 3.5 12 7 9.5 10.5" />
        </svg>
      </CommandBarIconButton>
    </div>
  )
}
function dispatchCommand(command: string): void {
  window.dispatchEvent(new CustomEvent(APP_COMMAND_EVENT_NAME, { detail: command }))
}

function useChromeState() {
  const read = () => ({
    sidebarVisible: document.body.dataset.sidebarVisible !== 'false',
    canGoBack: document.body.dataset.canGoBack === 'true',
    canGoForward: document.body.dataset.canGoForward === 'true',
  })
  const [state, setState] = useState(read)
  useEffect(() => {
    const observer = new MutationObserver(() => setState(read()))
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-sidebar-visible', 'data-can-go-back', 'data-can-go-forward'],
    })
    return () => observer.disconnect()
  }, [])
  return state
}

function CommandBarIconButton({
  label,
  disabled = false,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      title={label}
      disabled={disabled}
      className="command-bar__icon-btn"
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

function WindowControls({
  appWindow,
  locale,
  maximized,
}: {
  appWindow: ReturnType<typeof getCurrentWindow>
  locale: AppLocale
  maximized: boolean
}) {
  const minimizeLabel = translate(locale, 'window.minimize')
  const resizeLabel = translate(locale, maximized ? 'window.restore' : 'window.maximize')
  const closeLabel = translate(locale, 'window.close')
  return (
    <div className="command-bar__window-controls" data-no-drag>
      <WindowButton ariaLabel={minimizeLabel} onClick={() => void appWindow.minimize().catch(() => {})}>
        <MinimizeGlyph />
      </WindowButton>
      <WindowButton
        ariaLabel={resizeLabel}
        onClick={() => void appWindow.toggleMaximize().catch(() => {})}
      >
        {maximized ? <RestoreGlyph /> : <MaximizeGlyph />}
      </WindowButton>
      <WindowButton ariaLabel={closeLabel} close onClick={() => void appWindow.close().catch(() => {})}>
        <CloseGlyph />
      </WindowButton>
    </div>
  )
}

function WindowButton({
  ariaLabel,
  children,
  close = false,
  onClick,
}: {
  ariaLabel: string
  children: ReactNode
  close?: boolean
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={ariaLabel}
      className={[
        'command-bar__window-btn',
        close ? 'command-bar__window-btn--close' : '',
      ].join(' ')}
      onClick={onClick}
      data-no-drag
    >
      {children}
    </Button>
  )
}

function useWindowMaximizedState(enabled: boolean): boolean {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const appWindow = getCurrentWindow()
    let active = true
    const sync = () => {
      void appWindow.isMaximized().then((value) => {
        if (active) setMaximized(value)
      }).catch(() => {})
    }
    sync()
    const unlistenPromise = appWindow.onResized(sync)
    return () => {
      active = false
      void unlistenPromise.then((unlisten) => {
        cleanupTauriEventListener(unlisten)
      })
    }
  }, [enabled])
  return maximized
}

function readDocumentLocale(): AppLocale {
  if (typeof document === 'undefined') return 'en'
  return resolveEffectiveLocale(document.documentElement.lang)
}

function MinimizeGlyph() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
      <line x1="2.5" y1="6" x2="9.5" y2="6" />
    </svg>
  )
}

function MaximizeGlyph() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="2.5" y="2.5" width="7" height="7" rx="0.5" />
    </svg>
  )
}

function RestoreGlyph() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="2.5" y="3.8" width="6" height="6" rx="0.5" />
      <path d="M4 3.8 V 2.5 H 9.5 V 8" />
    </svg>
  )
}

function CloseGlyph() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
      <line x1="3" y1="3" x2="9" y2="9" />
      <line x1="9" y1="3" x2="3" y2="9" />
    </svg>
  )
}
