import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { StatusBar } from './StatusBar'
import type { VaultOption } from './StatusBar'
import { WorkspaceSidebar } from './WorkspaceSidebar'

const agent = createAgent()

afterEach(cleanup)

const vaults: VaultOption[] = [
  { label: 'Main Vault', path: '/Users/luca/Laputa', alias: 'main', mounted: true },
  { label: 'Work Vault', path: '/Users/luca/Work', alias: 'work', mounted: false },
]

function namedOnPageComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

function findNamed<T extends { label?: string; component: string }>(
  components: T[],
  component: string,
  label: string,
): T {
  const found = components.find((entry) => entry.component === component && entry.label === label)
  if (!found) throw new Error(`${component} "${label}" is missing from the snapshot`)
  return found
}

test.each(['status', 'sidebar'])('an agent can manage vaults from the %s switcher', async (placement) => {
  const onSwitchVault = vi.fn()
  const onSetDefaultWorkspace = vi.fn()
  const onUpdateWorkspaceIdentity = vi.fn()

  const vaultMenuProps = {
    vaultPath: '/Users/luca/Laputa',
    defaultWorkspacePath: '/Users/luca/Laputa',
    vaults,
    multiWorkspaceEnabled: true,
    onSwitchVault,
    onSetDefaultWorkspace,
    onUpdateWorkspaceIdentity,
  }
  render(placement === 'sidebar' ? (
    <WorkspaceSidebar dark={false} vaultMenu={vaultMenuProps}>{null}</WorkspaceSidebar>
  ) : (
    <StatusBar {...vaultMenuProps} noteCount={100} />
  ))
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedOnPageComponents()
  expect(components.map((entry) => entry.label)).toContain('Switch vault')

  const vaultMenu = findNamed(components, 'popover', 'Switch vault')
  expect(vaultMenu.actions, 'vault popover has no setOpen action').toContain('setOpen')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: vaultMenu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const mount = agent
    .snapshot()
    .find(
      (entry) =>
        entry.component === 'checkbox' && entry.label === 'Include Work Vault in the unified graph',
    )
  expect(mount, 'workspace mount checkbox is missing from the snapshot').toBeTruthy()

  await act(async () => {
    const checked = await agent.act({ steps: [{ ref: mount!.ref, action: 'setChecked', args: [true] }] })
    expect(checked.ok, checked.error?.message).toBe(true)
  })
  expect(onUpdateWorkspaceIdentity).toHaveBeenCalledWith('/Users/luca/Work', { mounted: true })

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: vaultMenu.ref, action: 'press', args: ['Work Vault'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })
  expect(onSetDefaultWorkspace).toHaveBeenCalledWith('/Users/luca/Work')
  expect(onSwitchVault).not.toHaveBeenCalled()
  expect(screen.queryByTestId('vault-menu-popover')).toBeNull()
})

test('an agent can open the git status popover and press Pull', async () => {
  const onTriggerSync = vi.fn()

  render(
    <StatusBar
      noteCount={100}
      vaultPath="/Users/luca/Laputa"
      vaults={vaults}
      onSwitchVault={vi.fn()}
      syncStatus="idle"
      remoteStatus={{ branch: 'main', ahead: 1, behind: 0, hasRemote: true }}
      onTriggerSync={onTriggerSync}
    />,
  )
  await act(async () => {
    await Promise.resolve()
  })

  const components = namedOnPageComponents()
  const syncPopover = findNamed(components, 'popover', 'Sync now')
  expect(syncPopover.actions, 'sync popover has no setOpen action').toContain('setOpen')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: syncPopover.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: syncPopover.ref, action: 'press', args: ['Pull'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })
  expect(onTriggerSync).toHaveBeenCalledOnce()
  expect(screen.queryByTestId('git-status-popup')).toBeNull()
})
