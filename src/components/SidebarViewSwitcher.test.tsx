import { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { describe, expect, it, vi } from 'vitest'
import type { AppLocale } from '../lib/i18n'
import type { SidebarView } from '../utils/sidebarViewEvents'
import { SidebarViewSwitcher } from './SidebarViewSwitcher'

const agent = createAgent()

function Switcher({ locale = 'en', onChange = () => {} }: { locale?: AppLocale; onChange?: (view: SidebarView) => void }) {
  const [view, setView] = useState<SidebarView>('files')
  return <SidebarViewSwitcher view={view} locale={locale} onViewChange={(next) => { setView(next); onChange(next) }} />
}

describe('SidebarViewSwitcher', () => {
  it('provides vertical, named controls with localized tooltips', () => {
    render(<Switcher locale="zh-CN" />)

    expect(screen.getByRole('group', { name: '侧边栏视图' })).toHaveAttribute('data-orientation', 'vertical')
    for (const label of ['文件', '标签', '搜索']) {
      const toggle = screen.getByRole('button', { name: label })
      expect(toggle).toHaveAttribute('title', label)
      expect(toggle).not.toHaveAttribute('aria-disabled')
    }
  })

  it('selects every view and keeps the active view selected on a second press', () => {
    const onChange = vi.fn()
    render(<Switcher onChange={onChange} />)

    for (const [label, value] of [['Tags', 'tags'], ['Search', 'search'], ['Files', 'files']]) {
      const toggle = screen.getByRole('button', { name: label })
      fireEvent.click(toggle)
      expect(onChange).toHaveBeenLastCalledWith(value)
      expect(toggle).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getAllByRole('button').filter((button) => button.getAttribute('aria-pressed') === 'true')).toHaveLength(1)
      fireEvent.click(toggle)
      expect(toggle).toHaveAttribute('aria-pressed', 'true')
    }
  })

  it('moves focus vertically and keeps one view tabbable', () => {
    render(<Switcher />)
    const files = screen.getByRole('button', { name: 'Files' })
    const tags = screen.getByRole('button', { name: 'Tags' })
    const search = screen.getByRole('button', { name: 'Search' })
    files.focus()
    fireEvent.keyDown(files, { key: 'ArrowDown' })
    expect(tags).toHaveFocus()
    expect(files).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('button').filter((button) => button.tabIndex === 0)).toEqual([tags])
    expect(files).toHaveAttribute('tabindex', '-1')
    fireEvent.keyDown(tags, { key: 'ArrowDown' })
    expect(search).toHaveFocus()
    fireEvent.keyDown(search, { key: 'ArrowUp' })
    expect(tags).toHaveFocus()
    fireEvent.keyDown(tags, { key: 'ArrowUp' })
    expect(files).toHaveFocus()
    fireEvent.keyDown(files, { key: 'ArrowDown' })
    expect(tags).toHaveFocus()
  })

  it('lets an agent discover and select all sidebar views', async () => {
    render(<Switcher />)
    const entries = agent.snapshot().filter((entry) => !entry.offPage && entry.component !== 'more')
    for (const entry of entries) expect(entry.label).toBeTruthy()
    expect(entries.map((entry) => entry.label)).toEqual(expect.arrayContaining(['Sidebar view', 'Files', 'Tags', 'Search']))

    for (const label of ['Tags', 'Search', 'Files']) {
      await act(async () => {
        const entry = entries.find((item) => item.label === label)!
        const result = await agent.act({ steps: [{ ref: entry.ref, action: 'setPressed', args: [true] }] })
        expect(result.ok, result.error?.message).toBe(true)
      })
      expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true')
    }
  })
})
