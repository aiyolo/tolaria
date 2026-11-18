import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { readFileSync } from 'node:fs'
import { afterEach, expect, test, vi } from 'vitest'
import { TwoColumnWorkspace } from './TwoColumnWorkspace'

const agent = createAgent()

afterEach(cleanup)

interface HarnessProps {
  onLeftWidthChange?: (width: number) => void
}

function Harness({ onLeftWidthChange }: HarnessProps) {
  return (
    <TwoColumnWorkspace
      sidebar={<div>Folder pane</div>}
      editor={<div>Editor pane</div>}
      leftWidth={300}
      onLeftWidthChange={(width) => onLeftWidthChange?.(width)}
      showSidebar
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

test('an agent finds every named control in the folder-and-editor layout', async () => {
  render(<Harness />)

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  expect(labels).toContain('Workspace layout')
  expect(screen.getByLabelText('Workspace layout')).toHaveAttribute('data-slot', 'resizable')
  expect(screen.getByRole('separator', { name: 'Resize navigation' })).toBeInTheDocument()
  expect(screen.getByText('Folder pane')).toBeVisible()
  expect(screen.getByText('Editor pane')).toBeVisible()
  expect(screen.queryByRole('tablist')).toBeNull()
  expect(screen.queryByText('Note pane')).toBeNull()
})

test('collapsing the folder navigation leaves the editor without a resize handle', () => {
  render(
    <TwoColumnWorkspace
      sidebar={<div>Folder pane</div>}
      editor={<div>Editor pane</div>}
      leftWidth={300}
      onLeftWidthChange={() => {}}
      showSidebar={false}
      layoutLabel="Workspace layout"
      resizeLabel="Resize navigation"
    />,
  )

  expect(screen.getByText('Editor pane')).toBeVisible()
  expect(screen.queryByText('Folder pane')).toBeNull()
  expect(screen.queryByRole('separator', { name: 'Resize navigation' })).toBeNull()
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

test('arrow keys move the resizable handle', async () => {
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

test('the frameless app shell does not paint a window border', () => {
  const appCss = readFileSync('src/App.css', 'utf8')
  const shellRule = appCss.match(/\.app-shell\s*{[^}]+}/)?.[0] ?? ''

  expect(shellRule).not.toContain('box-shadow')
})

test('the folder sidebar fills the navigation pane', () => {
  const appCss = readFileSync('src/App.css', 'utf8')
  const childRule = appCss.match(/\.app__navigation-panel > \*\s*{[^}]+}/)?.[0] ?? ''

  expect(childRule).toContain('flex: 1;')
  expect(childRule).toContain('min-width: 0;')
  const sidebarRule = appCss.match(/\.app__navigation-panel > \.app__sidebar\s*{[^}]+}/)?.[0] ?? ''
  expect(sidebarRule).toContain('flex: 1 1 0;')
  expect(sidebarRule).toContain('min-width: 0;')
})
