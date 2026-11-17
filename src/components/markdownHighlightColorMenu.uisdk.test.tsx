import { act, cleanup, render } from '@testing-library/react'
import { BlockNoteEditor } from '@blocknote/core'
import { createAgent } from '@ui-sdk/react/agent'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { serializeMarkdownHighlightAwareBlocks, injectMarkdownHighlightsInBlocks } from '../utils/markdownHighlightMarkdown'
import { schema } from './editorSchema'
import { MarkdownHighlightColorMenu } from './markdownHighlightColorMenu'
import { Button } from './ui/button'

const { trackEvent } = vi.hoisted(() => ({ trackEvent: vi.fn() }))

vi.mock('../lib/telemetry', () => ({ trackEvent }))

const agent = createAgent()

afterEach(cleanup)

const supportedLabels = ['Yellow', 'Green', 'Red', 'Blue', 'Purple']

function namedOnPageComponents() {
  const components = agent
    .snapshot()
    .filter((component) => !component.offPage && component.component !== 'more')
  for (const component of components) {
    expect(component.label, `${component.component} ${component.ref} has no name`).toBeTruthy()
  }
  return components
}

function findColorMenu(components: ReturnType<typeof namedOnPageComponents>) {
  const menu = components.find((component) => component.component === 'menu' && component.label === 'Choose highlight color')
  if (!menu) throw new Error(`color menu is missing from the snapshot: ${JSON.stringify(components)}`)
  return menu
}

async function editorWithHighlight() {
  const editor = BlockNoteEditor.create({ schema })
  const blocks = injectMarkdownHighlightsInBlocks(
    await editor.tryParseMarkdownToBlocks('==red words=='),
  ) as Parameters<typeof editor.replaceBlocks>[1]
  editor.replaceBlocks(editor.document, blocks)
  let range: { from: number; to: number } | null = null
  editor.prosemirrorState.doc.descendants((node, position) => {
    if (range || !node.isText) return
    const index = node.text?.indexOf('red words') ?? -1
    if (index !== -1) range = { from: position + index, to: position + index + 'red words'.length }
  })
  if (!range) throw new Error('red words range not found')
  return { editor, range }
}

function ColorMenuHarness({ editor, range }: {
  editor: ReturnType<typeof BlockNoteEditor.create>
  range: { from: number; to: number }
}) {
  const [open, setOpen] = useState(false)
  return (
    <MarkdownHighlightColorMenu
      currentColor="red"
      editor={editor}
      onOpenChange={setOpen}
      open={open}
      range={range}
      source="cursor"
      trigger={<Button aria-label="Choose highlight color" data-testid="highlightColorMenu">Choose</Button>}
    />
  )
}

test('an agent can open the markdown highlight color menu and recolor a range through the real callback', async () => {
  const { editor, range } = await editorWithHighlight()
  render(<ColorMenuHarness editor={editor} range={range} />)
  await act(async () => { await Promise.resolve() })

  const components = namedOnPageComponents()
  expect(components.map((component) => component.label)).toContain('Choose highlight color')
  const menu = findColorMenu(components)
  expect(menu.actions, 'color menu has no setOpen action').toContain('setOpen')

  await act(async () => {
    const opened = await agent.act({ steps: [{ ref: menu.ref, action: 'setOpen', args: [true] }] })
    expect(opened.ok, opened.error?.message).toBe(true)
  })

  const openMenu = findColorMenu(namedOnPageComponents())
  for (const label of supportedLabels) {
    expect(openMenu.buttons, `${label} is missing from the menu`).toContain(label)
  }

  await act(async () => {
    const pressed = await agent.act({ steps: [{ ref: openMenu.ref, action: 'press', args: ['Blue'] }] })
    expect(pressed.ok, pressed.error?.message).toBe(true)
  })

  expect(serializeMarkdownHighlightAwareBlocks(editor, editor.document)).toBe('==🔵red words==')
  expect(trackEvent).toHaveBeenCalledWith('markdown_highlight_color_selected', {
    color: 'blue',
    source: 'cursor',
  })
})
