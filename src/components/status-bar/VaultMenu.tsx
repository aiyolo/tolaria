import { CaretDown, Cube } from '@phosphor-icons/react'
import { createElement, useMemo, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ConfirmDeleteDialog } from '../ConfirmDeleteDialog'
import { translate } from '../../lib/i18n'
import { useMacosDismissableEscapeSurfaceRef } from '@/utils/macosDismissableEscapeSurface'
import type { VaultOption } from './types'
import { buildVaultActions } from './vaultMenuActions'
import { useIncludedVaults, useVaultMenuInteractions } from './vaultMenuInteractions'
import { VaultMenuList } from './VaultMenuList'
import type {
  VaultMenuActionComponentProps,
  VaultMenuHeaderProps,
  VaultMenuPopoverProps,
  VaultMenuRemoveConfirmDialogProps,
  VaultMenuWorkspaceSectionProps,
} from './vaultMenuComponentTypes'
import type { VaultAction, VaultMenuProps } from './vaultMenuTypes'

function VaultMenuHeader(props: VaultMenuHeaderProps) {
  const { locale, onOpenVaultSettings } = props
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 py-1.5">
      <span className="text-xs font-semibold text-foreground">
        {translate(locale, 'status.vault.availableHeader')}
      </span>
      {onOpenVaultSettings && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-auto rounded-sm px-1 py-0.5 text-xs font-medium text-foreground hover:bg-[var(--hover)]"
          onClick={onOpenVaultSettings}
          data-testid="vault-menu-manage-vaults"
        >
          {translate(locale, 'status.vault.manageWorkspaces')}
        </Button>
      )}
    </div>
  )
}

function VaultMenuWorkspaceSection(props: VaultMenuWorkspaceSectionProps) {
  const { locale, onOpenVaultSettings, setOpen } = props
  const openSettings = onOpenVaultSettings
    ? () => {
        onOpenVaultSettings()
        setOpen(false)
      }
    : undefined

  return (
    <>
      <VaultMenuHeader locale={locale} onOpenVaultSettings={openSettings} />
      <div className="vault-menu-divider" aria-hidden="true" />
    </>
  )
}

function VaultMenuAction(props: VaultMenuActionComponentProps) {
  const { Icon, labelKey, testId, accent = false, onClick, locale = 'en' } = props
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      onClick={onClick}
      className={cn(
        'h-auto w-full justify-start gap-2 rounded-md px-2 py-2 text-start text-xs font-medium whitespace-normal',
        accent ? 'text-[var(--accent-blue)]' : 'text-foreground',
      )}
      data-testid={testId}
    >
      {createElement(Icon, { size: 12 })}
      {translate(locale, labelKey)}
    </Button>
  )
}

function VaultMenuRemoveConfirmDialog(props: VaultMenuRemoveConfirmDialogProps) {
  const { locale, onRemoveVault, setOpen, setVaultPendingRemoval, vaultPendingRemoval } = props
  const closeDialog = () => setVaultPendingRemoval(null)
  const confirmRemoval = () => {
    if (vaultPendingRemoval) onRemoveVault?.(vaultPendingRemoval.path)
    setVaultPendingRemoval(null)
    setOpen(false)
  }

  return (
    <ConfirmDeleteDialog
      open={!!vaultPendingRemoval}
      title={translate(locale, 'status.vault.removeConfirmTitle')}
      message={translate(locale, 'status.vault.removeConfirmMessage', {
        label: vaultPendingRemoval?.label ?? '',
      })}
      confirmLabel={translate(locale, 'status.vault.removeConfirmAction')}
      onCancel={closeDialog}
      onConfirm={confirmRemoval}
    />
  )
}

function VaultMenuPopover(
  options: VaultMenuPopoverProps,
) {
  const {
    actions,
    canRemove,
    dark,
    defaultPath,
    disableMountToggleForPath,
    locale,
    multiWorkspaceEnabled,
    onMountedChange,
    onOpenVaultSettings,
    onRemoveVault,
    onReorderVaults,
    onSelectVault,
    setOpen,
    setVaultPendingRemoval,
    side,
    vaults,
  } = options
  const surfaceRef = useMacosDismissableEscapeSurfaceRef<HTMLDivElement>()
  // Keep popover presses out of the sidebar splitter's pointer hit area.
  const popupContainer = typeof document === 'undefined' ? null : document.body
  return (
    <PopoverContent
      ref={surfaceRef}
      container={popupContainer}
      data-testid="vault-menu-popover"
      side={side}
      align="start"
      sideOffset={8}
      collisionPadding={8}
      aria-label={translate(locale, 'status.vault.switch')}
      className="vault-menu-popover"
      data-theme={dark ? 'dark' : undefined}
      data-multi-workspace={multiWorkspaceEnabled || undefined}
    >
      <VaultMenuWorkspaceSection
        locale={locale}
        onOpenVaultSettings={multiWorkspaceEnabled ? onOpenVaultSettings : undefined}
        setOpen={setOpen}
      />
      <VaultMenuList
        canRemove={canRemove}
        defaultPath={defaultPath}
        disableMountToggleForPath={disableMountToggleForPath}
        locale={locale}
        multiWorkspaceEnabled={multiWorkspaceEnabled}
        onMountedChange={onMountedChange}
        onRemoveVault={onRemoveVault}
        onReorderVaults={onReorderVaults}
        onSelectVault={onSelectVault}
        setVaultPendingRemoval={setVaultPendingRemoval}
        vaults={vaults}
      />
      {actions.length > 0 && <div className="vault-menu-divider" aria-hidden="true" />}
      {actions.map((action) => (
        <VaultMenuAction
          key={action.key}
          Icon={action.Icon}
          labelKey={action.labelKey}
          testId={action.testId}
          accent={action.accent}
          locale={locale}
          onClick={() => {
            action.onClick()
            setOpen(false)
          }}
        />
      ))}
    </PopoverContent>
  )
}

const WINDOWS_LONG_PATH_PREFIX = '\\\\?\\'

function withoutWindowsLongPathPrefix(path: string): string {
  return path.startsWith(WINDOWS_LONG_PATH_PREFIX) ? path.slice(WINDOWS_LONG_PATH_PREFIX.length) : path
}

function workspacePathBasename(path: string): string {
  const normalized = withoutWindowsLongPathPrefix(path).replace(/\\/g, '/').replace(/\/+$/, '')
  return normalized.split('/').filter(Boolean).at(-1) ?? path
}

function isPathLikeWorkspaceLabel(label: string, path: string): boolean {
  const normalizedLabel = withoutWindowsLongPathPrefix(label.trim())
  const normalizedPath = withoutWindowsLongPathPrefix(path.trim())
  return normalizedLabel === normalizedPath
    || /^[a-zA-Z]:[\\/]/.test(normalizedLabel)
    || normalizedLabel.startsWith('\\\\')
    || normalizedLabel.startsWith('/')
}

export function VaultMenu(props: VaultMenuProps) {
  const {
    vaults,
    vaultPath,
    onSwitchVault,
    onOpenLocalFolder,
    onCreateEmptyVault,
    defaultWorkspacePath,
    onSetDefaultWorkspace,
    onOpenVaultSettings,
    onCloneVault,
    onCloneGettingStarted,
    onRemoveVault,
    multiWorkspaceEnabled = false,
    onReorderVaults,
    onUpdateWorkspaceIdentity,
    placement = 'status',
    dark = false,
    locale = 'en',
  } = props
  const [open, setOpen] = useState(false)
  const [vaultPendingRemoval, setVaultPendingRemoval] = useState<VaultOption | null>(null)
  const defaultPath = multiWorkspaceEnabled ? (defaultWorkspacePath ?? vaultPath) : vaultPath
  const activeVault = vaults.find((vault) => vault.path === defaultPath)
  const canRemove = !!onRemoveVault && vaults.length > 1
  const activeVaultPath = activeVault?.path ?? defaultPath ?? vaultPath
  const activeVaultLabel = activeVault && !isPathLikeWorkspaceLabel(activeVault.label, activeVaultPath)
    ? activeVault.label
    : workspacePathBasename(activeVaultPath) || translate(locale, 'status.vault.default')
  const side = placement === 'status' ? 'top' : 'bottom'
  const includedVaults = useIncludedVaults(vaults, defaultPath)
  const { disableMountToggleForPath, handleMountedChange, handleSelectVault } = useVaultMenuInteractions({
    defaultPath,
    includedVaults,
    multiWorkspaceEnabled,
    onSetDefaultWorkspace,
    onSwitchVault,
    onUpdateWorkspaceIdentity,
    setOpen,
    vaultPath,
  })

  const actions = useMemo<VaultAction[]>(() => {
    return buildVaultActions({
      multiWorkspaceEnabled,
      onCreateEmptyVault,
      onCloneGettingStarted,
      onCloneVault,
      onOpenLocalFolder,
    })
  }, [multiWorkspaceEnabled, onCreateEmptyVault, onCloneGettingStarted, onCloneVault, onOpenLocalFolder])

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          type="button"
          className={cn(buttonVariants({ variant: 'ghost', size: 'xs' }), 'vault-menu-trigger')}
          aria-label={translate(locale, 'status.vault.switch')}
          title={activeVaultPath}
          data-testid="status-vault-trigger"
          data-placement={placement}
        >
          <span className="vault-menu-trigger-icon" aria-hidden="true">
            {placement === 'sidebar' ? Array.from(activeVaultLabel.trim())[0]?.toLocaleUpperCase(locale) : <Cube size={15} />}
          </span>
          <span className="vault-menu-trigger-label truncate" title={activeVaultPath}>{activeVaultLabel}</span>
          <CaretDown className="vault-menu-trigger-caret" size={12} aria-hidden="true" />
        </PopoverTrigger>
        <VaultMenuPopover
          actions={actions}
          canRemove={canRemove}
          dark={dark}
          defaultPath={defaultPath}
          disableMountToggleForPath={disableMountToggleForPath}
          locale={locale}
          multiWorkspaceEnabled={multiWorkspaceEnabled}
          onMountedChange={handleMountedChange}
          onOpenVaultSettings={onOpenVaultSettings}
          onRemoveVault={onRemoveVault}
          onReorderVaults={onReorderVaults}
          onSelectVault={handleSelectVault}
          setOpen={setOpen}
          setVaultPendingRemoval={setVaultPendingRemoval}
          side={side}
          vaults={vaults}
        />
      </Popover>
      <VaultMenuRemoveConfirmDialog
        locale={locale}
        onRemoveVault={onRemoveVault}
        setOpen={setOpen}
        setVaultPendingRemoval={setVaultPendingRemoval}
        vaultPendingRemoval={vaultPendingRemoval}
      />
    </>
  )
}
