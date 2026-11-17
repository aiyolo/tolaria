import { act, cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, expect, test, vi } from 'vitest'
import { ImageLightbox } from './ImageLightbox'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

const agent = createAgent()

afterEach(cleanup)

function namedComponents() {
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== 'more')
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  return components
}

test('an agent can name the image lightbox and press Close to call onClose', async () => {
  const onClose = vi.fn()
  render(
    <ImageLightbox
      image={{ src: 'https://example.com/photo.png', alt: 'A lake' }}
      onClose={onClose}
    />,
  )

  expect(screen.getByTestId('image-lightbox-image')).toHaveAttribute('alt', 'A lake')

  const components = namedComponents()
  const labels = components.map((entry) => entry.label)
  expect(labels, 'dialog title is missing from the snapshot').toContain('Image preview')

  const dialog = components.find((entry) => entry.component === 'dialog')
  expect(dialog, 'image lightbox dialog is missing from the snapshot').toBeTruthy()
  expect(dialog?.buttons, 'Close is missing from the dialog').toContain('Close')

  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Close'] }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })

  expect(onClose).toHaveBeenCalledOnce()
})
