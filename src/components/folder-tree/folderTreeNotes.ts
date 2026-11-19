import type { VaultEntry } from '../../types'
import { folderNodeKey } from './folderTreeUtils'

function normalizeFolderPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
}

function isWindowsPath(path: string): boolean {
  return /^[a-z]:[\\/]/i.test(path) || path.startsWith('\\\\')
}

function pathRelativeToRoot(entryPath: string, rootPath?: string | null): string | null {
  const normalizedPath = normalizeFolderPath(entryPath)
  const normalizedRoot = rootPath ? normalizeFolderPath(rootPath) : ''
  if (!normalizedRoot) return normalizedPath || null
  const windows = isWindowsPath(rootPath ?? '')
  const comparedPath = windows ? normalizedPath.toLowerCase() : normalizedPath
  const comparedRoot = windows ? normalizedRoot.toLowerCase() : normalizedRoot
  if (comparedPath === comparedRoot) return ''
  if (comparedPath.startsWith(`${comparedRoot}/`)) return normalizedPath.slice(normalizedRoot.length + 1)
  if (/^(?:[a-z]:[\\/]|[\\/])/i.test(entryPath)) return null
  return normalizedPath || null
}

function indexKey(path: string, rootPath?: string): string {
  const windows = rootPath ? isWindowsPath(rootPath) : false
  const normalizedPath = normalizeFolderPath(path)
  const normalizedRoot = rootPath ? normalizeFolderPath(rootPath) : undefined
  return folderNodeKey({
    path: windows ? normalizedPath.toLowerCase() : normalizedPath,
    rootPath: windows ? normalizedRoot?.toLowerCase() : normalizedRoot,
  })
}

export interface FolderNotesIndex {
  scoped: boolean
  windows: boolean
  byFolder: Map<string, VaultEntry[]>
}

export function indexNotesByFolder(
  entries: VaultEntry[] | undefined,
  folders: { rootPath?: string }[],
  vaultRootPath?: string,
): FolderNotesIndex {
  const scoped = folders.some((folder) => Boolean(folder.rootPath))
  const windows = Boolean(vaultRootPath && isWindowsPath(vaultRootPath))
  const byFolder = new Map<string, VaultEntry[]>()

  for (const entry of entries ?? []) {
    const entryRootPath = entry.workspace?.path ?? vaultRootPath
    const relativePath = pathRelativeToRoot(entry.path, entryRootPath)
    if (!relativePath) continue

    const separator = relativePath.lastIndexOf('/')
    const path = separator === -1 ? '' : relativePath.slice(0, separator)
    const key = indexKey(path, entryRootPath)
    const lookupKey = scoped ? key : indexKey(windows ? path.toLowerCase() : path)
    const bucket = byFolder.get(lookupKey)
    if (bucket) bucket.push(entry)
    else byFolder.set(lookupKey, [entry])
  }

  return { scoped, windows, byFolder }
}

export function notesForFolder(
  index: FolderNotesIndex,
  node: { path: string; rootPath?: string; files?: VaultEntry[] },
  defaultRootPath?: string,
): VaultEntry[] {
  const rootPath = node.rootPath ?? defaultRootPath
  const path = !index.scoped && index.windows ? node.path.toLowerCase() : node.path
  const key = indexKey(path, index.scoped ? rootPath : undefined)
  const merged = new Map<string, VaultEntry>()

  for (const entry of index.byFolder.get(key) ?? []) merged.set(entry.path, entry)
  for (const entry of node.files ?? []) merged.set(entry.path, entry)

  return [...merged.values()].sort((a, b) => a.title.localeCompare(b.title))
}
