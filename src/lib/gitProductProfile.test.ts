import { describe, expect, it } from 'vitest'
import { PRODUCT_FEATURES } from './productFeatures'
import { resolvePlatformCapabilities } from './platformCapabilities'
import { areGitFeaturesEnabled } from './gitSettings'
import manifest from '../shared/appCommandManifest.json'

describe('local product Git profile', () => {
  it('disables Git even when an existing vault has it enabled', () => {
    expect(PRODUCT_FEATURES.git).toBe(false)
    expect(resolvePlatformCapabilities('tauri').git).toBe(false)
    expect(areGitFeaturesEnabled({ git_enabled: true })).toBe(false)
  })

  it('omits Git actions from the native menus', () => {
    const commands = manifest.menus.flatMap((menu) => menu.items.flatMap((item) =>
      'command' in item ? [item.command] : [],
    ))
    for (const command of ['goChanges', 'vaultAddRemote', 'vaultCommitPush', 'vaultPull', 'vaultResolveConflicts', 'vaultViewChanges']) {
      expect(commands).not.toContain(command)
    }
  })
})
