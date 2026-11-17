import { act, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { FolderContextMenu, type FolderContextMenuState } from './FolderContextMenu'

function setViewportSize(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true })
}

function renderFolderContextMenu(menu: FolderContextMenuState) {
  return render(
    <FolderContextMenu
      menu={menu}
      menuRef={createRef<HTMLDivElement>()}
      onCopyPath={vi.fn()}
      onDelete={vi.fn()}
      onRename={vi.fn()}
      onReveal={vi.fn()}
    />,
  )
}

describe('FolderContextMenu', () => {
  it('keeps the menu visible near the bottom-right viewport edge', async () => {
    setViewportSize(320, 180)
    renderFolderContextMenu({ path: 'projects', x: 312, y: 176, canRenameDelete: true })
    await act(async () => { await Promise.resolve() })

    const menu = screen.getByTestId('folder-context-menu')
    expect(menu).toBeVisible()
    expect(menu).toHaveAttribute('data-anchor-x', '312')
    expect(menu).toHaveAttribute('data-anchor-y', '176')
  })

  it('retains bounded folder menu width through ui-sdk state styling', async () => {
    setViewportSize(1024, 768)
    renderFolderContextMenu({ path: 'projects', x: 40, y: 64, canRenameDelete: true })
    await act(async () => { await Promise.resolve() })

    const menu = screen.getByTestId('folder-context-menu')
    expect(menu).toHaveClass('w-max')
    expect(menu).toHaveClass('min-w-[min(11.25rem,calc(100vw-16px))]')
    expect(menu).toHaveClass('max-w-[min(22rem,calc(100vw-16px))]')
  })
})
