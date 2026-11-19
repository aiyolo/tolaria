import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, open, readFile, readdir, rename, rm } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import {
  FOLDER_KEEP_FILE,
  type DeleteResult,
  type FileEntry,
  type FolderCreateResult,
  type FolderDeleteResult,
  type FolderRenameResult,
  type ListResponse,
  type RenameResult,
  type SearchResponse,
  type SearchResult,
  type SyncResult,
  type WriteOutcome,
  type WriteResult,
} from '../../../packages/protocol/src/index.ts'
import { notFound, stale, VaultError } from './errors.ts'
import type { VaultChange } from './gitSync.ts'
import { blobEtag, conflictCopyPath, vaultPath, type VaultPath } from './paths.ts'
import type { RenameOptions } from './renameTransaction.ts'
import { noteTitle } from './noteTitle.ts'
import { withTitle } from './renameLinks.ts'
import type {
  ChangeListener,
  CommitCoAuthors,
  Etag,
  FileProducer,
  TimedWriteResult,
  Timings,
  VaultApi,
  VaultEvent,
  WritePrecondition,
} from './vault.ts'

const STATE_VERSION = 1
/** How many recent pseudo-heads keep their changed-path lists for incremental indexes. */
const MAX_HISTORY = 128
const HEAD_PREFIX = 'tolaria-local-vault/v1\n'
const MATCHES_PER_FILE = 3
const MAX_MATCH_CHARS = 300
const TEMP_SUFFIX = '.tmp'

interface HistoryEntry {
  head: string
  paths: string[]
}

interface LocalState {
  version: number
  revision: number
  history: HistoryEntry[]
}

/** One snapshot change, applied under the vault lock together with the revision bump. */
interface Mutation {
  changes: VaultChange[]
  /** New content hash per path; null removes the path from the snapshot. */
  entries: { path: string; etag: string | null }[]
  /** Paths touched, for the change event and the pseudo-head history. */
  paths: string[]
}

export interface LocalVaultOptions {
  /** Root of the vault's real files. One process owns this directory exclusively. */
  dir: string
  now?: () => Date
  log?: (message: string) => void
  /** Receives the same change-feed events the git backend emits. */
  onVaultEvent?: VaultEvent
}

function unsupported(message: string): VaultError {
  // A refused operation must be visible: never pretend a multi-file change was committed.
  return new VaultError(501, 'not_implemented', `${message} (not available with the local vault backend)`)
}

/** The local-backend equivalent of the git vault's writeOutcome: content-addressed etags. */
function outcome(current: Etag | null, incoming: Etag, precondition: WritePrecondition): WriteOutcome {
  if (current === incoming) return 'unchanged'
  if (current === null) return precondition.kind === 'match' ? 'recreated' : 'created'
  if (precondition.kind === 'any') return 'updated'
  if (precondition.kind === 'match' && precondition.etag === current) return 'updated'
  return 'conflict'
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT'
}

/**
 * A production storage backend for a single server process that owns one local directory.
 * Files are real bytes under `dir`, writes are temp-file + rename, and etags are content
 * hashes. There is no git repository, remote, or background work: sync is a no-op and
 * operations that need an atomic multi-file transaction are refused explicitly.
 */
export class LocalVault implements VaultApi {
  private readonly dir: string
  private readonly statePath: string
  private readonly now: () => Date
  private readonly log: (message: string) => void
  private readonly onVaultEvent?: VaultEvent
  private readonly listeners: ChangeListener[] = []
  /** path -> etag, refreshed by each mutation under the lock. */
  private readonly files = new Map<string, string>()
  private history: HistoryEntry[] = []
  private revision = 0
  private head = ''
  private queue: Promise<unknown> = Promise.resolve()

  private constructor(dir: string, options: LocalVaultOptions) {
    this.dir = dir
    this.statePath = join(dirname(dir), '.tolaria-local', `${basename(dir)}.state.json`)
    this.now = options.now ?? (() => new Date())
    this.log = options.log ?? (() => {})
    this.onVaultEvent = options.onVaultEvent
  }

  static async open(options: LocalVaultOptions): Promise<LocalVault> {
    const dir = resolve(options.dir)
    await mkdir(dir, { recursive: true })
    const vault = new LocalVault(dir, options)
    for (const file of await vault.scanFiles()) vault.files.set(file.path, file.etag)
    await vault.loadState()
    vault.head = vault.computeHead()
    await vault.saveState()
    return vault
  }

  onChange(listener: ChangeListener): void {
    this.listeners.push(listener)
  }

  /** `head` is a content/revision pseudo-id, not a git commit; `branch` never claims git. */
  async info(): Promise<{ name: string; branch: string; head: string }> {
    return { name: basename(this.dir), branch: 'local', head: this.head }
  }

  /** Scans the real directory; every returned etag is the hash of the bytes on disk. */
  async list(prefix = ''): Promise<ListResponse> {
    const files = await this.scanFiles()
    return { head: this.head, files: files.filter((file) => file.path.startsWith(prefix)) }
  }

  async read(path: VaultPath): Promise<{ bytes: Buffer; etag: string }> {
    const vaultPathChecked = vaultPath(path)
    const full = this.diskPath(vaultPathChecked)
    await this.assertNoSymlink(full)
    const bytes = await this.readIfExists(full)
    if (!bytes) throw notFound(vaultPathChecked)
    return { bytes, etag: blobEtag(bytes) }
  }

  write(
    path: VaultPath,
    bytes: Uint8Array,
    precondition: WritePrecondition,
    _coAuthors: CommitCoAuthors = [],
  ): Promise<TimedWriteResult> {
    void _coAuthors
    return this.locked(async () => {
      const started = performance.now()
      const result = await this.store(path, bytes, precondition)
      const timings: Timings = { pullMs: 0, commitMs: performance.now() - started, pushMs: 0 }
      return { ...result, timings }
    })
  }

  update(path: VaultPath, produce: FileProducer, _coAuthors: CommitCoAuthors = []): Promise<TimedWriteResult | null> {
    void _coAuthors
    return this.locked(async () => {
      const started = performance.now()
      const checked = vaultPath(path)
      const full = this.diskPath(checked)
      await this.assertNoSymlink(full)
      const current = await this.readIfExists(full)
      const bytes = await produce(current ? { bytes: current, etag: blobEtag(current) } : null)
      if (!bytes) return null
      const precondition: WritePrecondition = current
        ? { kind: 'match', etag: blobEtag(current) }
        : { kind: 'absent' }
      const result = await this.store(checked, bytes, precondition)
      const timings: Timings = { pullMs: 0, commitMs: performance.now() - started, pushMs: 0 }
      return { ...result, timings }
    })
  }

  /**
   * A single-file move is atomic on the local filesystem. Link rewriting and a combined
   * move+retitle touch several files without a cross-file transaction, so they are refused.
   */
  rename(from: VaultPath, to: VaultPath, options: RenameOptions = {}, _coAuthors: CommitCoAuthors = []): Promise<RenameResult> {
    void _coAuthors
    return this.locked(async () => {
      if (options.rewriteLinks) {
        throw unsupported('rewriting wikilinks across notes needs an atomic multi-file transaction')
      }
      const source = vaultPath(from)
      const target = vaultPath(to)
      const sourceFull = this.diskPath(source)
      const targetFull = this.diskPath(target)
      await this.assertNoSymlink(sourceFull)
      await this.assertNoSymlink(targetFull)
      const bytes = await this.readIfExists(sourceFull)
      if (!bytes) throw notFound(source)
      const etag = blobEtag(bytes)
      if (options.ifMatch && options.ifMatch !== etag) throw stale(source, etag)
      const title = options.title?.trim()
      if (title !== undefined && title === '') throw new VaultError(400, 'invalid_request', 'title must not be empty')
      const oldTitle = options.oldTitle ?? (isMarkdown(source) ? noteTitle(bytes.toString('utf8'), source) : source)
      const rewritten = title !== undefined && title !== oldTitle && isMarkdown(target)

      if (source === target) {
        if (!rewritten) return { from, path: to, etag, commit: this.head, pushed: true }
        const content = withTitle(bytes.toString('utf8'), title as string)
        const next = Buffer.from(content, 'utf8')
        const nextEtag = blobEtag(next)
        await this.atomicWrite(targetFull, next)
        const head = await this.commit({
          changes: [{ kind: 'upsert', path: target }],
          entries: [{ path: target, etag: nextEtag }],
          paths: [target],
        })
        return { from, path: to, etag: nextEtag, commit: head, pushed: true }
      }

      if (rewritten) {
        throw unsupported('renaming a note and changing its title in one operation')
      }
      if (await this.exists(targetFull)) throw new VaultError(409, 'destination_exists', `${target} already exists`)
      await mkdir(dirname(targetFull), { recursive: true })
      await rename(sourceFull, targetFull)
      const head = await this.commit({
        changes: [{ kind: 'rename', from: source, to: target }],
        entries: [{ path: source, etag: null }, { path: target, etag }],
        paths: [source, target],
      })
      return { from, path: to, etag, commit: head, pushed: true }
    })
  }

  renameFolder(
    _from: VaultPath,
    _to: VaultPath,
    _options: { rewriteLinks?: boolean } = {},
    _coAuthors: CommitCoAuthors = [],
  ): Promise<FolderRenameResult> {
    void _from
    void _to
    void _options
    void _coAuthors
    return Promise.reject(
      unsupported('folder rename moves several files and needs an atomic multi-file transaction'),
    )
  }

  /** An empty folder is represented by its `.keep` file, as in the git backend. */
  createFolder(path: VaultPath, _coAuthors: CommitCoAuthors = []): Promise<FolderCreateResult> {
    void _coAuthors
    return this.locked(async () => {
      const folder = vaultPath(path)
      const full = this.diskPath(folder)
      await this.assertNoSymlink(full)
      const taken = [...this.files.keys()].some((file) => file === folder || file.startsWith(`${folder}/`))
      if (taken || (await this.exists(full))) {
        throw new VaultError(409, 'destination_exists', `${folder} already exists`)
      }
      const keep = `${folder}/${FOLDER_KEEP_FILE}` as VaultPath
      const keepFull = this.diskPath(keep)
      const etag = blobEtag(new Uint8Array())
      await this.atomicWrite(keepFull, new Uint8Array())
      const head = await this.commit({
        changes: [{ kind: 'upsert', path: keep }],
        entries: [{ path: keep, etag }],
        paths: [keep],
      })
      return { path: folder, commit: head, pushed: true }
    })
  }

  deleteFolder(_path: VaultPath, _coAuthors: CommitCoAuthors = []): Promise<FolderDeleteResult> {
    void _path
    void _coAuthors
    return Promise.reject(
      unsupported('folder delete removes several files and needs an atomic multi-file transaction'),
    )
  }

  remove(path: VaultPath, ifMatch: Etag, _coAuthors: CommitCoAuthors = []): Promise<DeleteResult> {
    void _coAuthors
    return this.locked(async () => {
      const checked = vaultPath(path)
      const full = this.diskPath(checked)
      await this.assertNoSymlink(full)
      const bytes = await this.readIfExists(full)
      if (!bytes) throw notFound(checked)
      const etag = blobEtag(bytes)
      if (etag !== ifMatch) throw stale(checked, etag)
      await rm(full)
      const head = await this.commit({
        changes: [{ kind: 'delete', path: checked }],
        entries: [{ path: checked, etag: null }],
        paths: [checked],
      })
      return { path: checked, commit: head, pushed: true }
    })
  }

  /** Case-insensitive literal search over local files, matching the git backend's `git grep -I -i -F`. */
  async search(query: string, limit: number): Promise<SearchResponse> {
    const files = await this.scanFiles()
    const needle = query.toLowerCase()
    const found = new Map<string, SearchResult>()
    for (const file of files) {
      if (file.path.toLowerCase().includes(needle)) {
        found.set(file.path, { path: file.path, pathMatch: true, matches: [] })
      }
    }
    for (const file of files) {
      const full = this.diskPath(vaultPath(file.path))
      await this.assertNoSymlink(full)
      const bytes = await readFile(full)
      if (bytes.includes(0)) continue // git grep -I skips binary files
      const lines = bytes.toString('utf8').split('\n')
      for (let line = 0; line < lines.length && found.get(file.path)?.matches.length !== MATCHES_PER_FILE; line++) {
        const text = lines[line] as string
        let from = 0
        while (true) {
          const at = text.toLowerCase().indexOf(needle, from)
          if (at < 0) break
          const result = found.get(file.path) ?? { path: file.path, pathMatch: false, matches: [] }
          result.matches.push({ line: line + 1, text: text.slice(0, MAX_MATCH_CHARS) })
          found.set(file.path, result)
          from = at + needle.length
          if (result.matches.length >= MATCHES_PER_FILE) break
        }
      }
    }
    const results = [...found.values()]
    return { results: results.slice(0, limit), truncated: results.length > limit }
  }

  /** There is no remote: the local directory is already the authoritative copy. */
  async syncNow(): Promise<SyncResult> {
    return { head: this.head, pulled: true, pushed: true }
  }

  async idle(): Promise<void> {
    await this.queue
  }

  /**
   * Paths touched since a pseudo-head. An unknown `from` conservatively reports every
   * current path (a superset of the real delta), so a client can never keep stale entries.
   */
  async diff(from: string, to: string): Promise<string[]> {
    if (from === to) return []
    if (to !== this.head) throw new VaultError(500, 'internal', 'diff target is not the current local head')
    const index = this.history.findIndex((entry) => entry.head === from)
    if (index < 0) return [...this.files.keys()]
    return this.pathsSince(index)
  }

  /** Null means "too far behind or head no longer known": callers then rebuild from scratch. */
  async changesSince(commit: string, limit: number): Promise<VaultChange[] | null> {
    if (commit === this.head) return []
    const index = this.history.findIndex((entry) => entry.head === commit)
    if (index < 0) return null
    const paths = this.pathsSince(index)
    if (paths.length > limit) return null
    return paths.map((path) =>
      this.files.has(path)
        ? { kind: 'upsert', path: path as VaultPath }
        : { kind: 'delete', path: path as VaultPath },
    )
  }

  /** Local-only shutdown: there is no git state to commit or push. */
  async flushAndPush(): Promise<void> {
    await this.locked(async () => {
      await this.saveState()
      this.log('local vault: no git remote; all changes are already on disk')
    })
  }

  /** Writes at `path` or, on a stale precondition, to a conflict copy next to it. */
  private async store(path: VaultPath, bytes: Uint8Array, precondition: WritePrecondition): Promise<WriteResult> {
    const checked = vaultPath(path)
    const full = this.diskPath(checked)
    await this.assertNoSymlink(full)
    const existing = await this.readIfExists(full)
    if (!existing && (await this.exists(full))) throw new VaultError(409, 'destination_exists', `${checked} is a folder`)
    const current = existing ? blobEtag(existing) : null
    const incoming = blobEtag(bytes)
    const result = outcome(current, incoming, precondition)
    if (result === 'unchanged') {
      return { outcome: result, path: checked, etag: incoming, commit: this.head, pushed: true }
    }
    const target = result === 'conflict'
      ? conflictCopyPath(checked, this.now(), (candidate) => this.files.has(candidate))
      : checked
    await this.atomicWrite(this.diskPath(target), bytes)
    const head = await this.commit({
      changes: [{ kind: 'upsert', path: target }],
      entries: [{ path: target, etag: incoming }],
      paths: [target],
    })
    const written: WriteResult = { outcome: result, path: target, etag: incoming, commit: head, pushed: true }
    if (result === 'conflict' && current !== null) written.current = { path: checked, etag: current }
    return written
  }

  /** Bumps revision/head, persists them, then emits changes strictly in listener order. */
  private async commit(mutation: Mutation): Promise<string> {
    for (const { path, etag } of mutation.entries) {
      if (etag === null) this.files.delete(path)
      else this.files.set(path, etag)
    }
    this.revision += 1
    this.head = this.computeHead()
    this.history.push({ head: this.head, paths: mutation.paths })
    if (this.history.length > MAX_HISTORY) this.history.splice(0, this.history.length - MAX_HISTORY)
    await this.saveState()
    if (mutation.changes.length > 0) {
      for (const listener of this.listeners) await listener(mutation.changes)
    }
    this.onVaultEvent?.({ type: 'commit', head: this.head, paths: mutation.paths })
    return this.head
  }

  private pathsSince(index: number): string[] {
    const paths = new Set<string>()
    for (let i = index + 1; i < this.history.length; i++) {
      for (const path of this.history[i]?.paths ?? []) paths.add(path)
    }
    return [...paths]
  }

  private computeHead(): string {
    const hash = createHash('sha1')
    hash.update(HEAD_PREFIX)
    hash.update(`${this.revision}\n`)
    const entries = [...this.files.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    for (const [path, etag] of entries) hash.update(`${path}\0${etag}\0`)
    return hash.digest('hex')
  }

  private async loadState(): Promise<void> {
    try {
      const value: unknown = JSON.parse(await readFile(this.statePath, 'utf8'))
      if (!value || typeof value !== 'object') throw new Error('not an object')
      const state = value as Partial<LocalState>
      if (state.version !== STATE_VERSION || !Number.isSafeInteger(state.revision) || (state.revision ?? -1) < 0 || !Array.isArray(state.history)) {
        throw new Error('unsupported or malformed local vault state')
      }
      this.revision = state.revision as number
      this.history = state.history.filter(
        (entry): entry is HistoryEntry =>
          entry instanceof Object && typeof entry.head === 'string' && Array.isArray(entry.paths),
      )
    } catch (error) {
      if (!isMissing(error)) this.log(`ignoring unusable local vault state: ${String(error)}`)
      this.revision = 0
      this.history = []
    }
  }

  private async saveState(): Promise<void> {
    const directory = dirname(this.statePath)
    await mkdir(directory, { recursive: true })
    const state: LocalState = { version: STATE_VERSION, revision: this.revision, history: this.history }
    await this.atomicWrite(this.statePath, Buffer.from(JSON.stringify(state), 'utf8'))
  }

  private diskPath(path: VaultPath): string {
    const full = resolve(this.dir, ...path.split('/'))
    const relativePath = relative(this.dir, full)
    if (relativePath === '' || relativePath === '..' || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
      throw new VaultError(400, 'invalid_path', `${path} leaves the vault directory`)
    }
    return full
  }

  /** Refuse symlinks anywhere below the root: a link could make a vault path reach outside it. */
  private async assertNoSymlink(full: string): Promise<void> {
    const relativePath = relative(this.dir, full)
    let current = this.dir
    for (const segment of relativePath.split(sep)) {
      current = join(current, segment)
      let info
      try {
        info = await lstat(current)
      } catch (error) {
        if (isMissing(error)) return
        throw error
      }
      if (info.isSymbolicLink()) {
        throw new VaultError(400, 'invalid_path', `symbolic links are not addressable in the local vault: ${segment}`)
      }
    }
  }

  private async exists(full: string): Promise<boolean> {
    try {
      await lstat(full)
      return true
    } catch (error) {
      if (isMissing(error)) return false
      throw error
    }
  }

  private async readIfExists(full: string): Promise<Buffer | null> {
    try {
      const info = await lstat(full)
      if (!info.isFile()) return null
      return await readFile(full)
    } catch (error) {
      if (isMissing(error)) return null
      throw error
    }
  }

  /** Same-directory temp file + rename: readers see either the old bytes or the new ones. */
  private async atomicWrite(full: string, bytes: Uint8Array): Promise<void> {
    await mkdir(dirname(full), { recursive: true })
    const temp = join(dirname(full), `.${basename(full)}.${process.pid}.${randomUUID()}${TEMP_SUFFIX}`)
    try {
      const handle = await open(temp, 'wx')
      try {
        await handle.writeFile(bytes)
        await handle.sync().catch(() => {}) // durability where supported; rename is the atomicity guarantee
      } finally {
        await handle.close()
      }
      await rename(temp, full)
    } catch (error) {
      await rm(temp, { force: true }).catch(() => {})
      throw error
    }
  }

  private async scanFiles(): Promise<FileEntry[]> {
    const files: FileEntry[] = []
    const walk = async (directory: string, prefix: string): Promise<void> => {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        if (entry.isSymbolicLink()) {
          this.log(`local vault: skipping symbolic link ${prefix}${entry.name}`)
          continue
        }
        const path = `${prefix}${entry.name}`
        const full = join(directory, entry.name)
        if (entry.isDirectory()) {
          await walk(full, `${path}/`)
        } else if (entry.isFile()) {
          let checked: VaultPath
          try {
            checked = vaultPath(path)
          } catch {
            this.log(`local vault: skipping unaddressable file ${path}`)
            continue
          }
          const bytes = await readFile(full)
          files.push({ path: checked, size: bytes.byteLength, etag: blobEtag(bytes) })
        }
      }
    }
    await walk(this.dir, '')
    return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  }

  private locked<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn)
    this.queue = run.catch(() => {})
    return run
  }

}

function isMarkdown(path: string): boolean {
  return path.toLowerCase().endsWith('.md')
}
