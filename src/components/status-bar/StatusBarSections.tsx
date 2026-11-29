import { GearSix as Settings, Moon, Sun } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import type { McpStatus } from '../../hooks/useMcpStatus'
import type { ThemeMode } from '../../lib/themeMode'
import { translate, type AppLocale } from '../../lib/i18n'
import { useStatusBarAddRemote } from '../../hooks/useStatusBarAddRemote'
import type { GitRemoteStatus, SyncStatus } from '../../types'
import { ActionTooltip } from '@/components/ui/action-tooltip'
import { AddRemoteModal } from '../AddRemoteModal'
import { Button } from '@/components/ui/button'
import {
  BranchBadge,
  CommitButton,
  ConflictBadge,
  ChangesBadge,
  McpBadge,
  MissingGitBadge,
  NoRemoteBadge,
  OfflineBadge,
  PulseBadge,
  SyncBadge,
  VaultReloadingBadge,
} from './StatusBarBadges'
import { ICON_STYLE } from './styles'
import type { VaultOption } from './types'
import { VaultMenu } from './VaultMenu'
import { formatShortcutDisplay } from '../../hooks/appCommandCatalog'
import type { GitRepositoryOption } from '../../utils/gitRepositories'

const SETTINGS_SHORTCUT = {
  shortcut: formatShortcutDisplay({ display: '⌘,' }),
} as const
const ZOOM_RESET_SHORTCUT = {
  shortcut: formatShortcutDisplay({ display: '⌘0' }),
} as const

interface StatusBarPrimarySectionProps {
  placement?: 'titlebar'
  workspaceControlsInSidebar?: boolean
  modifiedCount: number
  vaultPath: string
  defaultWorkspacePath?: string | null
  vaults: VaultOption[]
  multiWorkspaceEnabled?: boolean
  onSwitchVault: (path: string) => void
  onSetDefaultWorkspace?: (path: string) => void
  onOpenVaultSettings?: () => void
  onOpenLocalFolder?: () => void
  onCreateEmptyVault?: () => void
  onCloneVault?: () => void
  onCloneGettingStarted?: () => void
  onAddRemote?: () => void
  onClickPending?: () => void
  onClickPulse?: () => void
  onCommitPush?: () => void
  commitActionPending?: boolean
  gitFeaturesEnabled?: boolean
  onInitializeGit?: () => void
  isOffline?: boolean
  isVaultReloading?: boolean
  isGitVault?: boolean
  syncStatus: SyncStatus
  lastSyncTime: number | null
  conflictCount: number
  remoteStatus?: GitRemoteStatus | null
  repositories?: GitRepositoryOption[]
  selectedRepositoryPath?: string
  onRepositoryChange?: (path: string) => void
  onTriggerSync?: () => void
  onPullAndPush?: () => void
  onOpenConflictResolver?: () => void
  buildNumber?: string
  onCheckForUpdates?: () => void
  onRemoveVault?: (path: string) => void
  onReorderVaults?: (orderedPaths: string[]) => void
  onUpdateWorkspaceIdentity?: (path: string, patch: Partial<VaultOption>) => void
  mcpStatus?: McpStatus
  onInstallMcp?: () => void
  /** Replaces the git controls: the web status bar's sync pill. */
  syncPill?: ReactNode
  stacked?: boolean
  compact?: boolean
  locale?: AppLocale
}

interface StatusBarSecondarySectionProps {
  showSettings?: boolean
  noteCount: number
  zoomLevel: number
  themeMode?: ThemeMode
  onZoomReset?: () => void
  onToggleThemeMode?: () => void
  onOpenFeedback?: () => void
  onOpenDocs?: () => void
  onOpenSettings?: () => void
  stacked?: boolean
  compact?: boolean
  locale?: AppLocale
}

function StatusBarPrimaryBadges(options: {
  modifiedCount: number
  visibleRemoteStatus: GitRemoteStatus | null
  repositories?: GitRepositoryOption[]
  selectedRepositoryPath?: string
  onRepositoryChange?: (path: string) => void
  onAddRemote: () => void
  onClickPending?: () => void
  onCommitPush?: () => void
  commitActionPending?: boolean
  gitFeaturesEnabled: boolean
  onInitializeGit?: () => void
  syncStatus: SyncStatus
  lastSyncTime: number | null
  onTriggerSync?: () => void
  onPullAndPush?: () => void
  onOpenConflictResolver?: () => void
  conflictCount: number
  onClickPulse?: () => void
  isGitVault: boolean
  mcpStatus?: McpStatus
  onInstallMcp?: () => void
  isOffline: boolean
  isVaultReloading: boolean
  compact: boolean
  locale: AppLocale
}) {
  const { modifiedCount, visibleRemoteStatus, repositories, selectedRepositoryPath, onRepositoryChange, onAddRemote, onClickPending, onCommitPush, commitActionPending, gitFeaturesEnabled, onInitializeGit, syncStatus, lastSyncTime, onTriggerSync, onPullAndPush, onOpenConflictResolver, conflictCount, onClickPulse, isGitVault, mcpStatus, onInstallMcp, isOffline, isVaultReloading, compact, locale } = options
  return (
    <>
      <OfflineBadge isOffline={isOffline} showSeparator={!compact} compact={compact} locale={locale} />
      <VaultReloadingBadge isReloading={isVaultReloading} showSeparator={!compact} compact={compact} locale={locale} />
      {gitFeaturesEnabled && isGitVault ? (
        <>
          <BranchBadge remoteStatus={visibleRemoteStatus} showSeparator={!compact} compact={compact} locale={locale} />
          <NoRemoteBadge
            remoteStatus={visibleRemoteStatus}
            onAddRemote={onAddRemote}
            showSeparator={!compact}
            compact={compact}
            locale={locale}
          />
          <ChangesBadge
            count={modifiedCount}
            onClick={onClickPending}
            showSeparator={!compact}
            compact={compact}
            locale={locale}
          />
          <CommitButton
            onClick={onCommitPush}
            remoteStatus={visibleRemoteStatus}
            pending={commitActionPending}
            showSeparator={!compact}
            compact={compact}
            locale={locale}
          />
          <SyncBadge
            status={syncStatus}
            lastSyncTime={lastSyncTime}
            remoteStatus={visibleRemoteStatus}
            repositories={repositories}
            selectedRepositoryPath={selectedRepositoryPath}
            onRepositoryChange={onRepositoryChange}
            onTriggerSync={onTriggerSync}
            onPullAndPush={onPullAndPush}
            onOpenConflictResolver={onOpenConflictResolver}
            compact={compact}
            locale={locale}
          />
          <ConflictBadge
            count={conflictCount}
            onClick={onOpenConflictResolver}
            showSeparator={!compact}
            compact={compact}
            locale={locale}
          />
          <PulseBadge onClick={onClickPulse} showSeparator={!compact} compact={compact} locale={locale} />
        </>
      ) : gitFeaturesEnabled ? (
        <MissingGitBadge onClick={onInitializeGit} showSeparator={!compact} compact={compact} locale={locale} />
      ) : null}
      {mcpStatus && (
        <McpBadge
          status={mcpStatus}
          onInstall={onInstallMcp}
          showSeparator={!compact}
          compact={compact}
          locale={locale}
        />
      )}
    </>
  )
}

function primarySectionStyle(stacked: boolean, compact: boolean) {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: compact ? 4 : 8,
    rowGap: stacked ? 4 : 0,
    flex: 1,
    minWidth: 0,
    width: stacked ? '100%' : 'auto',
    flexBasis: stacked ? '100%' : 'auto',
    flexWrap: 'wrap',
  } as const
}

function PrimarySeparator({ compact }: { compact: boolean }) {
  return compact ? null : <span aria-hidden="true" className="status-bar-divider" />
}

function StatusBarGitControls(
  options: StatusBarPrimarySectionProps & {
    compact: boolean
    locale: AppLocale
  },
) {
  const { modifiedCount, vaultPath, onAddRemote, onClickPending, onCommitPush, commitActionPending, gitFeaturesEnabled, onInitializeGit, isOffline, isVaultReloading, isGitVault, syncStatus, lastSyncTime, conflictCount, remoteStatus, repositories, selectedRepositoryPath, onRepositoryChange, onTriggerSync, onPullAndPush, onOpenConflictResolver, onClickPulse, mcpStatus, onInstallMcp, compact, locale } = options
  const gitVaultPath = selectedRepositoryPath || vaultPath
  const { openAddRemote, closeAddRemote, showAddRemote, visibleRemoteStatus, handleRemoteConnected } =
    useStatusBarAddRemote({
    vaultPath: gitVaultPath,
    isGitVault: gitFeaturesEnabled !== false && isGitVault !== false,
    remoteStatus,
    onAddRemote,
  })

  return (
    <>
      <StatusBarPrimaryBadges
        modifiedCount={modifiedCount}
        visibleRemoteStatus={visibleRemoteStatus}
        repositories={repositories}
        selectedRepositoryPath={gitVaultPath}
        onRepositoryChange={onRepositoryChange}
        onAddRemote={() => {
          void openAddRemote()
        }}
        onClickPending={onClickPending}
        onCommitPush={onCommitPush}
        commitActionPending={commitActionPending}
        gitFeaturesEnabled={gitFeaturesEnabled !== false}
        onInitializeGit={onInitializeGit}
        syncStatus={syncStatus}
        lastSyncTime={lastSyncTime}
        onTriggerSync={onTriggerSync}
        onPullAndPush={onPullAndPush}
        onOpenConflictResolver={onOpenConflictResolver}
        conflictCount={conflictCount}
        onClickPulse={onClickPulse}
        isGitVault={isGitVault !== false}
        mcpStatus={mcpStatus}
        onInstallMcp={onInstallMcp}
        isOffline={isOffline === true}
        isVaultReloading={isVaultReloading === true}
        compact={compact}
        locale={locale}
      />
      <AddRemoteModal
        open={showAddRemote}
        vaultPath={gitVaultPath}
        onClose={closeAddRemote}
        onRemoteConnected={handleRemoteConnected}
      />
    </>
  )
}

export function StatusBarPrimarySection(options: StatusBarPrimarySectionProps) {
  const { vaultPath, defaultWorkspacePath, vaults, multiWorkspaceEnabled, onSwitchVault, onSetDefaultWorkspace, onOpenVaultSettings, onOpenLocalFolder, onCreateEmptyVault, onCloneVault, onCloneGettingStarted, onRemoveVault, onReorderVaults, onUpdateWorkspaceIdentity, syncPill, locale = 'en', stacked = false, compact = false } = options
  return (
    <div className="status-bar-primary" style={primarySectionStyle(stacked, compact)}>
      {!options.workspaceControlsInSidebar && (
        <>
          <VaultMenu
            vaults={vaults}
            placement={options.placement === 'titlebar' ? 'toolbar' : 'status'}
            vaultPath={vaultPath}
            defaultWorkspacePath={defaultWorkspacePath}
            multiWorkspaceEnabled={multiWorkspaceEnabled}
            onSwitchVault={onSwitchVault}
            onSetDefaultWorkspace={onSetDefaultWorkspace}
            onOpenVaultSettings={onOpenVaultSettings}
            onOpenLocalFolder={onOpenLocalFolder}
            onCreateEmptyVault={onCreateEmptyVault}
            onCloneVault={onCloneVault}
            onCloneGettingStarted={onCloneGettingStarted}
            {...{ onRemoveVault, onReorderVaults, onUpdateWorkspaceIdentity }}
            locale={locale}
          />
          <PrimarySeparator compact={compact} />
        </>
      )}
      {syncPill ?? <StatusBarGitControls {...options} compact={compact} locale={locale} />}
    </div>
  )
}

function ZoomResetButton({ zoomLevel, onZoomReset, locale }: { zoomLevel: number; onZoomReset?: () => void; locale: AppLocale }) {
  if (zoomLevel === 100) return null
  return (
    <ActionTooltip
      copy={{
        label: translate(locale, 'status.zoom.reset'),
        ...ZOOM_RESET_SHORTCUT,
      }}
      side="top"
    >
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="h-auto rounded-sm px-1 py-0.5 text-[12px] font-medium text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
        onClick={onZoomReset}
        aria-label={translate(locale, 'status.zoom.reset')}
        data-testid="status-zoom"
      >
        <span style={ICON_STYLE}>{zoomLevel}%</span>
      </Button>
    </ActionTooltip>
  )
}

function ThemeModeButton({ themeMode, onToggleThemeMode, locale }: { themeMode: ThemeMode; onToggleThemeMode?: () => void; locale: AppLocale }) {
  const ThemeIcon = themeMode === 'dark' ? Sun : Moon
  const themeTooltip = {
    label: translate(locale, themeMode === 'dark' ? 'status.theme.light' : 'status.theme.dark'),
  }

  return (
    <ActionTooltip copy={themeTooltip} side="top" align="end" contentTestId="status-theme-mode-tooltip">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
        onClick={onToggleThemeMode}
        disabled={!onToggleThemeMode}
        aria-label={themeTooltip.label}
        data-testid="status-theme-mode"
      >
        <ThemeIcon size={14} weight="regular" />
      </Button>
    </ActionTooltip>
  )
}

function SettingsButton({ onOpenSettings, locale }: { onOpenSettings?: () => void; locale: AppLocale }) {
  return (
    <ActionTooltip
      copy={{
        label: translate(locale, 'status.settings.open'),
        ...SETTINGS_SHORTCUT,
      }}
      side="top"
      align="end"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="text-muted-foreground hover:bg-[var(--hover)] hover:text-foreground"
        onClick={onOpenSettings}
        aria-label={translate(locale, 'status.settings.open')}
        data-testid="status-settings"
      >
        <Settings size={14} weight="regular" />
      </Button>
    </ActionTooltip>
  )
}

export function StatusBarSecondarySection(options: StatusBarSecondarySectionProps) {
  const { noteCount, zoomLevel, themeMode = 'light', onZoomReset, onToggleThemeMode, onOpenSettings, showSettings = true, locale = 'en', stacked = false, compact = false } = options
  void noteCount

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: stacked ? 'flex-end' : 'flex-start',
        gap: compact ? 2 : 4,
        flexShrink: 0,
        width: stacked ? '100%' : 'auto',
      }}
    >
      <ZoomResetButton zoomLevel={zoomLevel} onZoomReset={onZoomReset} locale={locale} />
      <ThemeModeButton themeMode={themeMode} onToggleThemeMode={onToggleThemeMode} locale={locale} />
      {showSettings && <SettingsButton onOpenSettings={onOpenSettings} locale={locale} />}
    </div>
  )
}
