import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

interface WindowConfigFile {
  app?: { windows?: Array<Record<string, unknown>> }
}

function readConfig(name: string): WindowConfigFile {
  const path = resolve(process.cwd(), 'src-tauri', name)
  return JSON.parse(readFileSync(path, 'utf8')) as WindowConfigFile
}

function mainWindow(config: WindowConfigFile): Record<string, unknown> {
  const window = config.app?.windows?.[0]
  if (!window) throw new Error('Expected a main window configuration')
  return window
}

describe('desktop window configuration', () => {
  it.each(['tauri.windows.conf.json', 'tauri.linux.conf.json'])(
    'disables native decorations for %s',
    (name) => {
      const window = mainWindow(readConfig(name))
      expect(window.decorations).toBe(false)
      expect(window.shadow).toBe(false)
    },
  )

  it('keeps native macOS decorations and traffic lights', () => {
    const window = mainWindow(readConfig('tauri.macos.conf.json'))
    expect(window.decorations).toBe(true)
    expect(window.titleBarStyle).toBe('Overlay')
  })
})
