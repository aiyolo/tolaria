import { act, cleanup, render } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createAgent } from '@ui-sdk/react/agent'
import { Folder } from '@phosphor-icons/react'
import type { VaultEntry, WorkspaceIdentity } from '../types'
import { makeEntry } from '../test-utils/noteListTestUtils'
import { ViewContextMenu } from './sidebar/SidebarViewActions'
import { ContextMenuOverlay } from './sidebar/SidebarSections'
import { VisibilityPopover, type SectionGroup } from './SidebarParts'

const agent = createAgent()

afterEach(cleanup)

const mainWorkspace: WorkspaceIdentity = {
  id: 'main',
  label: 'Main',
  alias: 'main',
  path: '/vault/main',
  shortLabel: 'MA',
  color: 'blue',
  icon: null,
  mounted: true,
  available: true,
  defaultForNewNotes: true,
}

const workWorkspace: WorkspaceIdentity = {
  id: 'work',
  label: 'Work',
  alias: 'work',
  path: '/vault/work',
  shortLabel: 'WK',
  color: 'green',
  icon: null,
  mounted: true,
  available: true,
  defaultForNewNotes: false,
}

function makeWorkspaceTypeEntry(title: string, visible: boolean | null, workspace: WorkspaceIdentity): VaultEntry {
  return makeEntry({
    path: `${workspace.path}/${title.toLowerCase()}.md`,
    filename: `${title.toLowerCase()}.md`,
    title,
    isA: 'Type',
    visible,
    workspace,
  })
}

const sections: SectionGroup[] = [{ label: 'Projects', type: 'Project', Icon: Folder }]

const entries: VaultEntry[] = [
  makeWorkspaceTypeEntry('Project', null, mainWorkspace),
  makeWorkspaceTypeEntry('Project', false, workWorkspace),
]

function SidebarControlsFixture({
  onEditView,
  onCustomizeView,
  onDeleteView,
  onStartRename,
  onCustomizeType,
  onDeleteType,
  onToggleVisibility,
}: {
  onEditView: () => void
  onCustomizeView: () => void
  onDeleteView: () => void
  onStartRename: () => void
  onCustomizeType: () => void
  onDeleteType: () => void
  onToggleVisibility: (type: string, typeEntryPath?: string) => void
}) {
  return (
    <div>
      <ViewContextMenu
        pos={{ x: 40, y: 64 }}
        canEdit
        canCustomize
        canDelete
        locale="en"
        innerRef={createRef<HTMLDivElement>()}
        onEdit={onEditView}
        onCustomize={onCustomizeView}
        onDelete={onDeleteView}
      />
      <ContextMenuOverlay
        pos={{ x: 40, y: 64 }}
        type="Project"
        innerRef={createRef<HTMLDivElement>()}
        onStartRename={onStartRename}
        onOpenCustomize={onCustomizeType}
        onDelete={onDeleteType}
        locale="en"
      />
      <div style={{ position: 'relative' }}>
        <VisibilityPopover
          entries={entries}
          sections={sections}
          isSectionVisible={() => true}
          onToggle={onToggleVisibility}
          locale="en"
        />
      </div>
    </div>
  )
}

describe('Sidebar ui-sdk controls', () => {
  test('names every control and lets an agent setOpen, press, and setChecked with real callbacks', async () => {
    const onEditView = vi.fn()
    const onCustomizeView = vi.fn()
    const onDeleteView = vi.fn()
    const onStartRename = vi.fn()
    const onCustomizeType = vi.fn()
    const onDeleteType = vi.fn()
    const onToggleVisibility = vi.fn()

    render(
      <SidebarControlsFixture
        onEditView={onEditView}
        onCustomizeView={onCustomizeView}
        onDeleteView={onDeleteView}
        onStartRename={onStartRename}
        onCustomizeType={onCustomizeType}
        onDeleteType={onDeleteType}
        onToggleVisibility={onToggleVisibility}
      />,
    )
    await act(async () => { await Promise.resolve() })

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== 'more')
    for (const component of components) {
      expect(component.label, `${component.component} ${component.ref} has no name`).toBeTruthy()
    }
    const labels = components.map((component) => component.label ?? '')
    const normalizedLabels = labels.map((label) => label.toLowerCase())
    for (const label of ['views', 'types', 'show in sidebar', 'toggle projects ma', 'toggle projects wk']) {
      expect(normalizedLabels, `${label} is missing from the snapshot`).toContain(label)
    }

    const viewMenu = components.find(
      (component) => component.component === 'menu' && component.label?.toLowerCase() === 'views',
    )
    if (!viewMenu) throw new Error('view context menu is missing from the snapshot')
    expect(viewMenu.actions).toEqual(expect.arrayContaining(['setOpen']))
    expect(viewMenu.buttons).toEqual(expect.arrayContaining(['Edit view', 'Delete view']))

    const typeMenu = components.find(
      (component) => component.component === 'menu' && component.label?.toLowerCase() === 'types',
    )
    if (!typeMenu) throw new Error('type context menu is missing from the snapshot')
    expect(typeMenu.buttons).toEqual(expect.arrayContaining(['Delete type']))

    const mainCheckbox = components.find(
      (component) => component.component === 'checkbox' && component.label === 'Toggle Projects MA',
    )
    if (!mainCheckbox) throw new Error('workspace visibility checkbox is missing from the snapshot')
    expect(mainCheckbox.actions).toEqual(expect.arrayContaining(['setChecked']))

    await act(async () => {
      const closed = await agent.act({
        steps: [{ ref: viewMenu.ref, action: 'setOpen', args: [false] }],
      })
      expect(closed.ok, closed.error?.message).toBe(true)

      const opened = await agent.act({
        steps: [{ ref: viewMenu.ref, action: 'setOpen', args: [true] }],
      })
      expect(opened.ok, opened.error?.message).toBe(true)

      const pressed = await agent.act({
        steps: [{ ref: viewMenu.ref, action: 'press', args: ['Delete view'] }],
      })
      expect(pressed.ok, pressed.error?.message).toBe(true)

      const deletedType = await agent.act({
        steps: [{ ref: typeMenu.ref, action: 'press', args: ['Delete type'] }],
      })
      expect(deletedType.ok, deletedType.error?.message).toBe(true)

      const unchecked = await agent.act({
        steps: [{ ref: mainCheckbox.ref, action: 'setChecked', args: [false] }],
      })
      expect(unchecked.ok, unchecked.error?.message).toBe(true)
    })

    expect(onDeleteView).toHaveBeenCalledTimes(1)
    expect(onDeleteType).toHaveBeenCalledWith('Project')
    expect(onToggleVisibility).toHaveBeenCalledWith('Project', '/vault/main/project.md')
    expect(onEditView).not.toHaveBeenCalled()
    expect(onCustomizeView).not.toHaveBeenCalled()
    expect(onStartRename).not.toHaveBeenCalled()
    expect(onCustomizeType).not.toHaveBeenCalled()
  })
})
