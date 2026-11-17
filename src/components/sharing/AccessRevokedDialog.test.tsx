import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccessRevokedDialog } from './AccessRevokedDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

afterEach(cleanup)

function renderDialog(onShowSharedWithMe: () => void) {
  render(
    <AccessRevokedDialog
      open
      onShowSharedWithMe={onShowSharedWithMe}
      locale="en"
    />,
  )
}

describe('AccessRevokedDialog', () => {
  it('renders the revoked access title and description', () => {
    renderDialog(vi.fn())
    expect(screen.getByText('Access removed')).toBeInTheDocument()
    expect(screen.getByText('This note or vault is no longer shared with you.')).toBeInTheDocument()
  })

  it('keeps both navigation buttons and their testids', () => {
    renderDialog(vi.fn())
    expect(screen.getByTestId('access-revoked-shared-with-me')).toHaveTextContent('Shared with me')
    expect(screen.getByTestId('access-revoked-home')).toHaveTextContent('Go to my vault')
  })

  it('calls onShowSharedWithMe from the shared-with-me button', () => {
    const onShowSharedWithMe = vi.fn()
    renderDialog(onShowSharedWithMe)
    fireEvent.click(screen.getByTestId('access-revoked-shared-with-me'))
    expect(onShowSharedWithMe).toHaveBeenCalledOnce()
  })

  it('navigates home from the my-vault button', () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign, pathname: '/' })
    renderDialog(vi.fn())
    fireEvent.click(screen.getByTestId('access-revoked-home'))
    expect(assign).toHaveBeenCalledWith('/')
    vi.unstubAllGlobals()
  })

  it('does not close on Escape or a press outside', () => {
    renderDialog(vi.fn())
    const dialog = screen.getByTestId('access-revoked-dialog')

    fireEvent.keyDown(dialog, { key: 'Escape' })
    fireEvent.pointerDown(document.body)

    expect(screen.getByTestId('access-revoked-dialog')).toBeInTheDocument()
    expect(screen.getByText('Access removed')).toBeInTheDocument()
  })
})
