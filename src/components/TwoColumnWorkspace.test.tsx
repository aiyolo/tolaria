import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { TwoColumnWorkspace, type LeftPaneTab } from './TwoColumnWorkspace'

const agent = createAgent()

afterEach(cleanup)

interface HarnessProps {
  onTabChange?: (tab: LeftPaneTab) => void
  onLeftWidthChange?: (width: number) => void
}

function Harness({ onTabChange, onLeftWidthChange }: HarnessProps) {
  const [tab, setTab] = useState<LeftPaneTab>('folders')
  return (
    <TwoColumnWorkspace
      sidebar={<div>Folder pane</div>}
      noteList={<div>Note pane</div>}
      editor={<div>Editor pane</div>}
      leftWidth={300}
      onLeftWidthChange={(width) => onLeftWidthChange?.(width)}
      showSidebar
      showNoteList
      tab={tab}
      onTabChange={(next) => {
        setTab(next)
        onTabChange?.(next)
      }}
      foldersLabel="Folders"
      notesLabel="Notes"
      navigationLabel="Workspace navigation"
      layoutLabel="Workspace layout"
      resizeLabel="Resize navigation"
    />
  )
}

async function settleLayout() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

test('an agent finds every named control and can switch both tabs', async () => {
  const onTabChange = vi.fn()
  render(<Harness onTabChange={onTabChange} />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of ['Workspace navigation', 'Workspace layout']) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }
  expect(screen.getByRole('tablist', { name: 'Workspace navigation' })).toBeInTheDocument()
  expect(screen.getByLabelText('Workspace layout')).toHaveAttribute('data-slot', 'resizable')
  expect(screen.getByRole('separator', { name: 'Resize navigation' })).toBeInTheDocument()

  const navigation = components.find((entry) => entry.label === 'Workspace navigation')
  for (const name of ['Folders', 'Notes']) {
    expect(navigation?.items?.map((item) => item.label), `${name} is missing from the tab items`).toContain(name)
  }

  for (const name of ['Notes', 'Folders'] as const) {
    const item = navigation?.items?.find((entry) => entry.label === name)
    if (!item) throw new Error(`${name} is missing from the tab items`)
    await act(async () => {
      const result = await agent.act({
        steps: [{ ref: 'Workspace navigation', action: 'setValue', args: [item.value] }],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(onTabChange).toHaveBeenCalledWith(name === 'Notes' ? 'notes' : 'folders')
    expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name })).toBeVisible()
    expect(screen.getByText(name === 'Notes' ? 'Note pane' : 'Folder pane')).toBeVisible()
  }
})

test('an agent can set the layout and the workspace reports the new width', async () => {
  const onLeftWidthChange = vi.fn()
  render(<Harness onLeftWidthChange={onLeftWidthChange} />)
  await settleLayout()

  const handle = screen.getByRole('separator', { name: 'Resize navigation' })
  const before = handle.getAttribute('aria-valuenow')
  const layout = agent.snapshot().find((entry) => entry.label === 'Workspace layout' && !entry.offPage)
  expect(layout?.actions).toContain('setLayout')

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: 'Workspace layout', action: 'setLayout', args: ['30,70'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(handle.getAttribute('aria-valuenow')).not.toBe(before)
  expect(handle).toHaveAttribute('aria-valuenow', '30')
  expect(onLeftWidthChange).toHaveBeenCalledWith(Math.round(0.3 * window.innerWidth))
})

test('arrow keys switch tabs and keep the controlled state in sync', () => {
  const onTabChange = vi.fn()
  render(<Harness onTabChange={onTabChange} />)

  screen.getByRole('tab', { name: 'Folders' }).focus()
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Folders' }), { key: 'ArrowRight' })
  expect(onTabChange).toHaveBeenCalledWith('notes')
  expect(screen.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('tabpanel', { name: 'Notes' })).toBeVisible()

  fireEvent.keyDown(screen.getByRole('tab', { name: 'Notes' }), { key: 'ArrowLeft' })
  expect(onTabChange).toHaveBeenCalledWith('folders')
  expect(screen.getByRole('tab', { name: 'Folders' })).toHaveAttribute('aria-selected', 'true')
  expect(screen.getByRole('tabpanel', { name: 'Folders' })).toBeVisible()
})

// jsdom does not synthesize a button's native click from Enter/Space, so tab
// activation through those keys needs a real browser (testing.md, "A real browser").
test.skip('Enter and Space activate the focused tab', async () => {
  const onTabChange = vi.fn()
  render(<Harness onTabChange={onTabChange} />)
  const notesTab = screen.getByRole('tab', { name: 'Notes' })
  notesTab.focus()

  fireEvent.keyDown(notesTab, { key: 'Enter' })
  expect(onTabChange).toHaveBeenCalledWith('notes')
  expect(screen.getByRole('tabpanel', { name: 'Notes' })).toBeVisible()

  const foldersTab = screen.getByRole('tab', { name: 'Folders' })
  foldersTab.focus()
  fireEvent.keyDown(foldersTab, { key: ' ' })
  expect(onTabChange).toHaveBeenCalledWith('folders')
  expect(screen.getByRole('tabpanel', { name: 'Folders' })).toBeVisible()
})

test('the note list fills the navigation panel instead of shrinking to content width', () => {
  const appCss = readFileSync('src/App.css', 'utf8')
  const noteListRule = appCss.match(/\.app__note-list\s*{[^}]+}/)?.[0] ?? ''

  expect(noteListRule).toContain('flex: 1 1 0;')
  expect(noteListRule).toContain('min-width: 0;')
  expect(noteListRule).not.toContain('flex: 0 0 auto;')
  expect(noteListRule).not.toContain('min-width: 220px;')
})

test('ArrowRight and ArrowLeft move the resizable handle', async () => {
  render(<Harness />)
  await settleLayout()

  const handle = screen.getByRole('separator', { name: 'Resize navigation' })
  const before = Number(handle.getAttribute('aria-valuenow'))
  expect(Number.isFinite(before)).toBe(true)

  handle.focus()
  fireEvent.keyDown(handle, { key: 'ArrowRight' })
  expect(Number(handle.getAttribute('aria-valuenow'))).toBe(before + 1)

  fireEvent.keyDown(handle, { key: 'ArrowLeft' })
  expect(Number(handle.getAttribute('aria-valuenow'))).toBe(before)
})
