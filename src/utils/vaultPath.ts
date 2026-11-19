const WINDOWS_LONG_PATH_PREFIX = '\\\\?\\'

export function normalizeVaultPath(path: string): string {
  let value = path.trim()
  if (value.startsWith(`${WINDOWS_LONG_PATH_PREFIX}UNC\\`)) {
    value = `\\\\${value.slice(WINDOWS_LONG_PATH_PREFIX.length + 4)}`
  } else if (value.startsWith(WINDOWS_LONG_PATH_PREFIX)) {
    value = value.slice(WINDOWS_LONG_PATH_PREFIX.length)
  }

  if (value.startsWith('file://')) {
    try {
      const parsed = new URL(value)
      if (parsed.protocol === 'file:') {
        const decoded = decodeURIComponent(parsed.pathname)
        value = parsed.hostname ? `//${parsed.hostname}${decoded}` : /^\/[A-Za-z]:/.test(decoded) ? decoded.slice(1) : decoded
      }
    } catch {
      // Keep the original value when it is not a valid file URL.
    }
  }

  return value
}

export function basenameFromVaultPath(path: string, fallback = 'Vault'): string {
  const trimmed = normalizeVaultPath(path).replace(/[\\/]+$/, '')
  return trimmed.split(/[\\/]/).filter(Boolean).pop() || fallback
}

export function parentVaultPath(path: string): string {
  const normalized = normalizeVaultPath(path).replace(/[\\/]+$/, '')
  if (!normalized) return ''

  const separatorIndex = Math.max(normalized.lastIndexOf('\\'), normalized.lastIndexOf('/'))
  if (separatorIndex < 0) return ''
  if (/^[A-Za-z]:[\\/]?$/.test(normalized.slice(0, separatorIndex + 1))) {
    return normalized.slice(0, separatorIndex + 1)
  }

  return normalized.slice(0, separatorIndex) || normalized
}

export function joinVaultPath(parent: string, name: string): string {
  const normalized = normalizeVaultPath(parent)
  const trimmedParent = /^[A-Za-z]:[\\/]$/.test(normalized) ? normalized : normalized.replace(/[\\/]+$/, '')
  const trimmedName = name.replace(/^[\\/]+/, '')
  if (!trimmedParent) return trimmedName
  if (/^[A-Za-z]:[\\/]$/.test(trimmedParent)) return `${trimmedParent}${trimmedName}`
  const separator = /^[A-Za-z]:[\\/]?$/.test(trimmedParent) || (trimmedParent.includes('\\') && !trimmedParent.includes('/')) ? '\\' : '/'
  return `${trimmedParent}${separator}${trimmedName}`
}

export function repoNameFromVaultUrl(url: string): string {
  const trimmed = url.trim().replace(/[\\/]+$/, '')
  if (!trimmed) return ''
  const segment = trimmed.split(/[/:]/).filter(Boolean).pop() ?? ''
  return segment.replace(/\.git$/i, '')
}

export function suggestVaultPath(repoUrl: string, defaultVaultPath?: string): string {
  const name = repoNameFromVaultUrl(repoUrl)
  if (!name) return ''
  const parent = defaultVaultPath?.trim() ? parentVaultPath(defaultVaultPath) : ''
  return parent ? joinVaultPath(parent, name) : `~/Vaults/${name}`
}

export function isVaultLikePath(value: string): boolean {
  return /[\\/]/.test(normalizeVaultPath(value))
}
