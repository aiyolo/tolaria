import { useEffect, useState } from 'react'
import { DiscordLogo } from '@phosphor-icons/react'
import { ActionTooltip } from '@/components/ui/action-tooltip'
import { Button } from '@/components/ui/button'
import type { McpStatus } from '../hooks/useMcpStatus'
import type { ThemeMode } from '../lib/themeMode'
import { translate, type AppLocale } from '../lib/i18n'
import type { GitRemoteStatus, SyncStatus } from '../types'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { GitRepositoryOption } from '../utils/gitRepositories'
import { StatusBarPrimarySection, StatusBarSecondarySection } from './status-bar/StatusBarSections'
import { isRemoteBrowserShell } from './status-bar/syncPillState'
import { WebSyncPill } from './status-bar/WebSyncPill'
import { SharingStatusButton } from './sharing/SharingStatusButton'
import type { VaultOption } from './status-bar/types'
import { CONTRIBUTION_ANALYTICS_EVENT, TOLARIA_DISCORD_INVITE_URL } from '../constants/feedback'
import { trackEvent } from '../lib/telemetry'
import { openExternalUrl } from '../utils/url'

export type { VaultOption } from './status-bar/types'

const COMPACT_STATUS_BAR_MAX_WIDTH = 1000

function getWindowWidth() {
  return typeof window === 'undefined' ? Number.POSITIVE_INFINITY : window.innerWidth
}

function getStatusBarLayout(windowWidth: number) {
  const compact = windowWidth <= COMPACT_STATUS_BAR_MAX_WIDTH

  return {
    compact,
    stacked: false,
  }
}

function useStatusBarTicker() {
  const [, setTick] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setTick((tick) => tick + 1), 30_000)
    return () => clearInterval(id)
  }, [])
}

function useStatusBarLayout() {
  const [windowWidth, setWindowWidth] = useState(() => getWindowWidth())

  useEffect(() => {
    if (typeof window === 'undefined') return

    const handleResize = () => setWindowWidth(getWindowWidth())

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return getStatusBarLayout(windowWidth)
}

interface StatusBarProps {
  placement?: 'titlebar'
  workspaceControlsInSidebar?: boolean
  noteCount: number
  modifiedCount?: number
  vaultPath: string
  defaultWorkspacePath?: string | null
  vaults: VaultOption[]
  multiWorkspaceEnabled?: boolean
  onSwitchVault: (path: string) => void
  onSetDefaultWorkspace?: (path: string) => void
  onOpenSettings?: () => void
  onOpenVaultSettings?: () => void
  onOpenLocalFolder?: () => void
  onCreateEmptyVault?: () => void
  onCloneVault?: () => void
  onCloneGettingStarted?: () => void
  onClickPending?: () => void
  onClickPulse?: () => void
  onCommitPush?: () => void
  commitActionPending?: boolean
  gitFeaturesEnabled?: boolean
  onInitializeGit?: () => void
  isOffline?: boolean
  isVaultReloading?: boolean
  isGitVault?: boolean
  syncStatus?: SyncStatus
  lastSyncTime?: number | null
  conflictCount?: number
  remoteStatus?: GitRemoteStatus | null
  repositories?: GitRepositoryOption[]
  selectedRepositoryPath?: string
  onRepositoryChange?: (path: string) => void
  onTriggerSync?: () => void
  onPullAndPush?: () => void
  onOpenConflictResolver?: () => void
  zoomLevel?: number
  themeMode?: ThemeMode
  onZoomReset?: () => void
  onToggleThemeMode?: () => void
  onOpenFeedback?: () => void
  onOpenDocs?: () => void
  buildNumber?: string
  onCheckForUpdates?: () => void
  onRemoveVault?: (path: string) => void
  onReorderVaults?: (orderedPaths: string[]) => void
  onUpdateWorkspaceIdentity?: (path: string, patch: Partial<VaultOption>) => void
  aiFeaturesEnabled?: boolean
  mcpStatus?: McpStatus
  onInstallMcp?: () => void
  locale?: AppLocale
}

interface StatusBarFooterProps extends StatusBarProps {
  compact: boolean
  stacked: boolean
  /** The web build: one sync pill stands in for the git controls. */
  webSync: boolean
}

function webSyncPill({ webSync, isOffline, isVaultReloading, locale = 'en' }: StatusBarFooterProps) {
  if (!webSync) return undefined
  return <WebSyncPill isOffline={isOffline === true} isReloading={isVaultReloading === true} locale={locale} />
}

function StatusBarPrimaryFromFooter(options: StatusBarFooterProps) {
  return (
    <StatusBarPrimarySection
      {...options}
      modifiedCount={options.modifiedCount ?? 0}
      syncStatus={options.syncStatus ?? 'idle'}
      lastSyncTime={options.lastSyncTime ?? null}
      conflictCount={options.conflictCount ?? 0}
      mcpStatus={options.aiFeaturesEnabled === false ? undefined : options.mcpStatus}
      syncPill={webSyncPill(options)}
    />
  )
}

function StatusBarSecondaryFromFooter(options: StatusBarFooterProps) {
  const {
    noteCount,
    zoomLevel = 100,
    themeMode = 'light',
    onZoomReset,
    onToggleThemeMode,
    onOpenFeedback,
    onOpenDocs,
    onOpenSettings,
    locale = 'en',
    compact,
    stacked,
    webSync,
    workspaceControlsInSidebar,
    placement,
  } = options
  return (
    <div className="status-bar-utilities">
      {webSync && <SharingStatusButton locale={locale} />}
      <StatusBarSecondarySection
        noteCount={noteCount}
        zoomLevel={zoomLevel}
        themeMode={themeMode}
        onZoomReset={onZoomReset}
        onToggleThemeMode={onToggleThemeMode}
        onOpenFeedback={onOpenFeedback}
        onOpenDocs={onOpenDocs}
        onOpenSettings={onOpenSettings}
        showSettings={placement === 'titlebar' || !workspaceControlsInSidebar}
        locale={locale}
        stacked={stacked}
        compact={compact}
      />
      {placement !== 'titlebar' && <ActionTooltip copy={{ label: translate(locale, 'feedback.community.title') }} side="top" align="end">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
          onClick={() => {
            trackEvent(CONTRIBUTION_ANALYTICS_EVENT, { action: 'discord', surface: 'status_bar' })
            void openExternalUrl(TOLARIA_DISCORD_INVITE_URL)
          }}
          aria-label={translate(locale, 'feedback.community.title')}
          data-testid="status-discord"
        >
          <DiscordLogo size={14} weight="regular" />
        </Button>
      </ActionTooltip>}
    </div>
  )
}

function StatusBarFooter(props: StatusBarFooterProps) {
  if (props.placement === 'titlebar') {
    return (
      <div className="workspace-status-controls" data-testid="workspace-status-controls" data-no-drag>
        <StatusBarPrimaryFromFooter {...props} />
        <StatusBarSecondaryFromFooter {...props} />
      </div>
    )
  }

  return (
    <footer
      data-testid="status-bar"
      className="app__status-bar"
    >
      <StatusBarPrimaryFromFooter {...props} />
      <StatusBarSecondaryFromFooter {...props} />
    </footer>
  )
}

export function StatusBar(props: StatusBarProps) {
  useStatusBarTicker()
  const { compact, stacked } = useStatusBarLayout()
  const [webSync] = useState(isRemoteBrowserShell)

  return (
    <TooltipProvider>
      <StatusBarFooter {...props} compact={props.placement === 'titlebar' || compact} stacked={stacked} webSync={webSync} />
    </TooltipProvider>
  )
}
