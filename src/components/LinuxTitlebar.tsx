import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, FolderSimple, MagnifyingGlass, SidebarSimple } from '@phosphor-icons/react'
import { Toggle, ToggleGroup, ToggleIcon } from '@ui-sdk/react/toggle'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { APP_COMMAND_EVENT_NAME } from '../hooks/appCommandDispatcher'
import { useDragRegion } from '../hooks/useDragRegion'
import { resolveEffectiveLocale, translate, type AppLocale } from '../lib/i18n'
import { shouldUseCustomWindowChrome } from '../utils/platform'
import { dispatchSidebarView, readSidebarView, type SidebarView } from '../utils/sidebarViewEvents'
import { cleanupTauriEventListener } from '../utils/tauriEventCleanup'
import { Button } from './ui/button'

export const LINUX_TITLEBAR_HEIGHT = 32

const RESIZE_EDGE = 6

type ResizeDirection =
  | 'East'
  | 'North'
  | 'NorthEast'
  | 'NorthWest'
  | 'South'
  | 'SouthEast'
  | 'SouthWest'
  | 'West'

type LinuxTitlebarProps = {
  locale?: AppLocale
}

const RESIZE_HANDLES: ReadonlyArray<{
  cursor: CSSProperties['cursor']
  direction: ResizeDirection
  style: CSSProperties
}> = [
  { direction: 'North', cursor: 'ns-resize', style: { top: 0, left: RESIZE_EDGE, right: RESIZE_EDGE, height: RESIZE_EDGE } },
  { direction: 'South', cursor: 'ns-resize', style: { bottom: 0, left: RESIZE_EDGE, right: RESIZE_EDGE, height: RESIZE_EDGE } },
  { direction: 'West', cursor: 'ew-resize', style: { top: RESIZE_EDGE, bottom: RESIZE_EDGE, left: 0, width: RESIZE_EDGE } },
  { direction: 'East', cursor: 'ew-resize', style: { top: RESIZE_EDGE, bottom: RESIZE_EDGE, right: 0, width: RESIZE_EDGE } },
  { direction: 'NorthWest', cursor: 'nwse-resize', style: { top: 0, left: 0, width: RESIZE_EDGE, height: RESIZE_EDGE } },
  { direction: 'NorthEast', cursor: 'nesw-resize', style: { top: 0, right: 0, width: RESIZE_EDGE, height: RESIZE_EDGE } },
  { direction: 'SouthWest', cursor: 'nesw-resize', style: { bottom: 0, left: 0, width: RESIZE_EDGE, height: RESIZE_EDGE } },
  { direction: 'SouthEast', cursor: 'nwse-resize', style: { bottom: 0, right: 0, width: RESIZE_EDGE, height: RESIZE_EDGE } },
]

export function LinuxTitlebar({ locale: localeOverride }: LinuxTitlebarProps = {}) {
  const customChromeEnabled = shouldUseCustomWindowChrome()
  const [documentLocale, setDocumentLocale] = useState(readDocumentLocale)
  const locale = localeOverride ?? documentLocale
  const { dragRegionRef } = useDragRegion<HTMLDivElement>()
  const maximized = useLinuxMaximizedState(customChromeEnabled)
  const chromeState = useTitlebarChromeState(customChromeEnabled)
  const handleSidebarViewChange = (view: SidebarView) => {
    chromeState.setSidebarView(view)
    document.body.dataset.sidebarView = view
    dispatchSidebarView(view)
  }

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
    <>
      <ResizeHandles />
      <div
        ref={dragRegionRef}
        className="fixed top-0 right-0 left-0 z-[1000] flex items-center justify-between border-b border-transparent bg-[var(--surface-sidebar)] select-none"
        style={{ height: LINUX_TITLEBAR_HEIGHT }}
        data-testid="linux-titlebar"
      >
        <div className="flex h-full items-center gap-0.5 pl-1" data-no-drag>
          <TitlebarIconButton
            locale={locale}
            labelKey={chromeState.sidebarVisible ? 'sidebar.action.collapse' : 'sidebar.action.expand'}
            onClick={() => dispatchTitlebarCommand(chromeState.sidebarVisible ? 'view-editor-only' : 'view-all')}
          >
            <SidebarSimple size={16} weight="regular" />
          </TitlebarIconButton>
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-border/70" />
          <ToggleGroup
            value={[chromeState.sidebarView]}
            onValueChange={(value) => {
              const next = value[0]
              if (next === 'files' || next === 'search') handleSidebarViewChange(next)
            }}
            aria-label={translate(locale, 'sidebar.view.switcher')}
            deselectable={false}
            className="flex items-center gap-0.5"
            data-no-drag
          >
            <Toggle value="files" aria-label={translate(locale, 'sidebar.view.files')} className={TITLEBAR_TOGGLE_CLASS}>
              <ToggleIcon><FolderSimple size={16} weight="regular" /></ToggleIcon>
            </Toggle>
            <Toggle value="search" aria-label={translate(locale, 'sidebar.view.search')} className={TITLEBAR_TOGGLE_CLASS}>
              <ToggleIcon><MagnifyingGlass size={16} weight="regular" /></ToggleIcon>
            </Toggle>
          </ToggleGroup>
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-border/70" />
          <TitlebarIconButton
            locale={locale}
            labelKey="command.navigation.goBack"
            disabled={!chromeState.canGoBack}
            onClick={() => dispatchTitlebarCommand('view-go-back')}
          >
            <ArrowLeft size={16} weight="regular" />
          </TitlebarIconButton>
          <TitlebarIconButton
            locale={locale}
            labelKey="command.navigation.goForward"
            disabled={!chromeState.canGoForward}
            onClick={() => dispatchTitlebarCommand('view-go-forward')}
          >
            <ArrowRight size={16} weight="regular" />
          </TitlebarIconButton>
        </div>
        <TitlebarWindowControls appWindow={appWindow} locale={locale} maximized={maximized} />
      </div>
    </>
  )
}

function dispatchTitlebarCommand(command: string): void {
  window.dispatchEvent(new CustomEvent(APP_COMMAND_EVENT_NAME, { detail: command }))
}

const TITLEBAR_TOGGLE_CLASS = 'h-7 w-7 rounded-md text-muted-foreground hover:bg-foreground/10 hover:text-foreground data-[pressed]:bg-foreground/10 data-[pressed]:text-foreground'

function TitlebarIconButton({
  locale,
  labelKey,
  disabled = false,
  onClick,
  children,
}: {
  locale: AppLocale
  labelKey: Parameters<typeof translate>[1]
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  const label = translate(locale, labelKey)
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      title={label}
      disabled={disabled}
      className="h-7 w-7 rounded-md text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-35"
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

function useTitlebarChromeState(enabled: boolean) {
  const read = () => ({
    sidebarVisible: document.body.dataset.sidebarVisible !== 'false',
    canGoBack: document.body.dataset.canGoBack === 'true',
    canGoForward: document.body.dataset.canGoForward === 'true',
    sidebarView: readSidebarView(),
  })
  const [state, setState] = useState(read)

  useEffect(() => {
    if (!enabled) return
    const observer = new MutationObserver(() => setState(read()))
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-sidebar-visible', 'data-can-go-back', 'data-can-go-forward', 'data-sidebar-view'],
    })
    return () => observer.disconnect()
  }, [enabled])

  const setSidebarView = (sidebarView: SidebarView) => setState((current) => ({ ...current, sidebarView }))

  return { ...state, setSidebarView }
}

function readDocumentLocale(): AppLocale {
  if (typeof document === 'undefined') return 'en'
  return resolveEffectiveLocale(document.documentElement.lang)
}

function useLinuxMaximizedState(enabled: boolean): boolean {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!enabled) return

    const appWindow = getCurrentWindow()
    let active = true

    const syncMaximizeState = () => {
      void appWindow.isMaximized().then((value) => {
        if (active) setMaximized(value)
      }).catch(() => {})
    }

    syncMaximizeState()
    const unlistenPromise = appWindow.onResized(syncMaximizeState)

    return () => {
      active = false
      void unlistenPromise.then(cleanupTauriEventListener).catch(() => {})
    }
  }, [enabled])

  return maximized
}

function ResizeHandles() {
  if (!shouldUseCustomWindowChrome()) return null

  const startResize = (direction: ResizeDirection) => (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return

    event.preventDefault()
    void getCurrentWindow().startResizeDragging(direction).catch(() => {})
  }

  return (
    <>
      {RESIZE_HANDLES.map(({ cursor, direction, style }) => (
        <div
          key={direction}
          aria-hidden
          className="fixed z-[1001]"
          data-no-drag
          onMouseDown={startResize(direction)}
          style={{ ...style, cursor }}
        />
      ))}
    </>
  )
}

function TitlebarWindowControls({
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
    <div className="flex h-full items-center" data-no-drag>
      <TitlebarButton ariaLabel={minimizeLabel} onClick={() => void appWindow.minimize().catch(() => {})}>
        <MinimizeIcon />
      </TitlebarButton>
      <TitlebarButton
        ariaLabel={resizeLabel}
        onClick={() => void appWindow.toggleMaximize().catch(() => {})}
      >
        {maximized ? <RestoreIcon /> : <MaximizeIcon />}
      </TitlebarButton>
      <TitlebarButton
        ariaLabel={closeLabel}
        close
        onClick={() => void appWindow.close().catch(() => {})}
      >
        <CloseIcon />
      </TitlebarButton>
    </div>
  )
}

function TitlebarButton({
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
        'h-full w-[46px] rounded-none text-foreground/70 hover:text-foreground',
        close ? 'hover:bg-destructive hover:text-destructive-foreground' : 'hover:bg-foreground/10',
      ].join(' ')}
      onClick={onClick}
      data-no-drag
    >
      {children}
    </Button>
  )
}

function MinimizeIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
      <line x1="2.5" y1="6" x2="9.5" y2="6" />
    </svg>
  )
}

function MaximizeIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="2.5" y="2.5" width="7" height="7" rx="0.5" />
    </svg>
  )
}

function RestoreIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="2.5" y="3.8" width="6" height="6" rx="0.5" />
      <path d="M4 3.8 V 2.5 H 9.5 V 8" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
      <line x1="3" y1="3" x2="9" y2="9" />
      <line x1="9" y1="3" x2="3" y2="9" />
    </svg>
  )
}
