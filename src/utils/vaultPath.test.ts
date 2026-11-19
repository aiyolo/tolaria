import { describe, expect, it } from 'vitest'
import {
  basenameFromVaultPath,
  joinVaultPath,
  normalizeVaultPath,
  parentVaultPath,
  repoNameFromVaultUrl,
  suggestVaultPath,
} from './vaultPath'

describe('vaultPath', () => {
  it('normalizes Windows long paths and file URLs', () => {
    expect(normalizeVaultPath('\\\\?\\C:\\Users\\me\\Vaults\\repo')).toBe('C:\\Users\\me\\Vaults\\repo')
    expect(normalizeVaultPath('file:///C:/Users/me/Vaults/repo')).toBe('C:/Users/me/Vaults/repo')
    expect(normalizeVaultPath('file://server/share/repo')).toBe('//server/share/repo')
    expect(normalizeVaultPath('\\\\?\\UNC\\server\\share\\repo')).toBe('\\\\server\\share\\repo')
  })

  it('reads basenames from Windows and POSIX paths', () => {
    expect(basenameFromVaultPath('C:\\Users\\me\\Vaults\\Getting Started')).toBe('Getting Started')
    expect(basenameFromVaultPath('C:\\Users\\me\\Vaults\\Getting Started\\')).toBe('Getting Started')
    expect(basenameFromVaultPath('\\\\?\\C:\\Users\\me\\Vaults\\repo')).toBe('repo')
    expect(basenameFromVaultPath('/Users/me/Vaults/repo')).toBe('repo')
  })

  it('finds the parent directory on Windows', () => {
    expect(parentVaultPath('C:\\Users\\me\\Vaults\\Getting Started')).toBe('C:\\Users\\me\\Vaults')
    expect(parentVaultPath('C:\\Getting Started')).toBe('C:\\')
    expect(parentVaultPath('/Users/me/Vaults/repo')).toBe('/Users/me/Vaults')
  })

  it('joins paths with the native separator', () => {
    expect(joinVaultPath('C:\\Users\\me\\Vaults', 'my-repo')).toBe('C:\\Users\\me\\Vaults\\my-repo')
    expect(joinVaultPath('/Users/me/Vaults', 'my-repo')).toBe('/Users/me/Vaults/my-repo')
    expect(joinVaultPath('C:\\', 'my-repo')).toBe('C:\\my-repo')
  })

  it('suggests a real local path from a repository URL', () => {
    expect(repoNameFromVaultUrl('git@github.com:user/my-vault.git')).toBe('my-vault')
    expect(suggestVaultPath('https://gitlab.com/user/my-vault.git', 'C:\\Users\\me\\Vaults\\Getting Started'))
      .toBe('C:\\Users\\me\\Vaults\\my-vault')
    expect(suggestVaultPath('https://gitlab.com/user/my-vault.git', '/Users/me/Vaults/Getting Started'))
      .toBe('/Users/me/Vaults/my-vault')
    expect(suggestVaultPath('https://gitlab.com/user/my-vault.git')).toBe('~/Vaults/my-vault')
  })
})
