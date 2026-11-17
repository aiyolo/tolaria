import { describe, expect, it } from 'vitest'
import { createTranslator } from '../lib/i18n'
import { APP_COMMAND_IDS, APP_COMMAND_MENU_SECTIONS, getAppCommandMenuSections } from './appCommandCatalog'

function commandIdsForSection(section: ReturnType<typeof getAppCommandMenuSections>[number] | undefined): string[] {
  return section?.items.flatMap(item => item.kind === 'command' ? [item.commandId] : []) ?? []
}

describe('appCommandCatalog', () => {
  it('does not expose the AI panel toggle in the View menu', () => {
    const viewMenu = APP_COMMAND_MENU_SECTIONS.find(section => section.label === 'View')
    const commandIds = commandIdsForSection(viewMenu)

    expect(commandIds).not.toContain(APP_COMMAND_IDS.viewToggleAiChat)
    expect(commandIds).toContain(APP_COMMAND_IDS.viewToggleProperties)
    expect(viewMenu?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        commandId: APP_COMMAND_IDS.viewToggleProperties,
        label: 'Toggle Properties Panel',
        menuItemId: APP_COMMAND_IDS.viewToggleProperties,
      }),
    ]))
  })

  it('localizes custom desktop menu labels', () => {
    const viewMenu = getAppCommandMenuSections(createTranslator('zh-CN')).find(section => section.label === '视图')

    expect(viewMenu?.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        commandId: APP_COMMAND_IDS.viewToggleProperties,
        label: '切换属性面板',
        menuItemId: APP_COMMAND_IDS.viewToggleProperties,
      }),
      expect.objectContaining({
        commandId: APP_COMMAND_IDS.viewZoomReset,
        label: '实际大小',
      }),
    ]))
    expect(commandIdsForSection(viewMenu)).not.toContain(APP_COMMAND_IDS.viewToggleAiChat)
  })
})
