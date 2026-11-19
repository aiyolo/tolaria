import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ChangeEmitter } from '../src/changeEmitter.ts'
import type { ChangeEvent } from '../../../packages/protocol/src/index.ts'
import { VaultError } from '../src/errors.ts'
import { LocalVault } from '../src/localVault.ts'
import { blobEtag, type VaultPath, vaultPath } from '../src/paths.ts'
import { createVaultServer } from '../src/server.ts'
import { LocalDiskStore } from '../src/store.ts'

const TOKEN = 'local-vault-test-token'
const path = (value: string): VaultPath => vaultPath(value)
/** Deliberately unvalidated: used to prove LocalVault rejects hostile paths itself. */
const rawPath = (value: string): VaultPath => value as VaultPath

let root: string
let dir: string
let vault: LocalVault
let server: Server
let base: string
let changes: ChangeEmitter
let events: ChangeEvent[]

async function start(): Promise<void> {
  changes = new ChangeEmitter()
  server = await createVaultServer({
    vault,
    store: new LocalDiskStore(join(root, 'state')),
    token: TOKEN,
    maxBodyBytes: 1024 * 1024,
    collab: false,
    changes,
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

function call(urlPath: string, init: RequestInit = {}): Promise<Response> {
  return fetch(new URL(urlPath, base), {
    ...init,
    headers: { authorization: `Bearer ${TOKEN}`, ...(init.headers as Record<string, string>) },
  })
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'tolaria-local-vault-test-'))
  dir = join(root, 'data', 'vault')
  events = []
  vault = await LocalVault.open({ dir, onVaultEvent: (event) => events.push(event) })
})

afterEach(async () => {
  if (server) {
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
  await vault.idle()
  await rm(root, { recursive: true, force: true })
})

describe('LocalVault storage', () => {
  it('starts an HTTP server without any git repository and reports a non-git branch', async () => {
    await start()
    const response = await call('/v1/vault')
    expect(response.status).toBe(200)
    const body = (await response.json()) as { vault: { name: string; branch: string; head: string } }
    expect(body.vault.name).toBe('vault')
    expect(body.vault.branch).toBe('local')
    expect(body.vault.head).toMatch(/^[0-9a-f]{40}$/)
    expect(await readdir(dir)).not.toContain('.git')
  })

  it('writes real files atomically and derives etags from content', async () => {
    const bytes = new TextEncoder().encode('---\ntype: Note\n---\n# Hello\n')
    const result = await vault.write(path('notes/hello.md'), bytes, { kind: 'absent' })
    expect(result.outcome).toBe('created')
    expect(result.pushed).toBe(true)
    expect(result.etag).toBe(blobEtag(bytes))
    expect(result.etag).toMatch(/^[0-9a-f]{40}$/)
    expect((await readFile(join(dir, 'notes', 'hello.md'))).toString('utf8')).toBe('---\ntype: Note\n---\n# Hello\n')
    const { etag } = await vault.read(path('notes/hello.md'))
    expect(etag).toBe(result.etag)
    expect(await readdir(join(dir, 'notes'))).toEqual(['hello.md'])
    const list = await vault.list()
    expect(list.files).toEqual([{ path: 'notes/hello.md', size: bytes.byteLength, etag: result.etag }])
    expect(list.head).toBe(result.commit)
  })

  it('emits changes to listeners serially and advances the pseudo head', async () => {
    const order: string[] = []
    vault.onChange(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      order.push('first')
    })
    vault.onChange(async () => {
      order.push('second')
    })
    const first = await vault.write(path('a.md'), new TextEncoder().encode('one'), { kind: 'absent' })
    const second = await vault.write(path('b.md'), new TextEncoder().encode('two'), { kind: 'absent' })
    expect(order).toEqual(['first', 'second', 'first', 'second'])
    expect(first.commit).not.toBe(second.commit)
    expect(events.map((event) => event.type)).toEqual(['commit', 'commit'])
    expect(events[1]?.paths).toEqual(['b.md'])
  })

  it('converges two concurrent HTTP editors to the file plus a conflict copy', async () => {
    await start()
    const create = await call('/v1/files/notes/shared.md', {
      method: 'PUT',
      headers: { 'if-none-match': '*' },
      body: 'base',
    })
    expect(create.status).toBe(201)
    const baseEtag = create.headers.get('etag')
    expect(baseEtag).toBeTruthy()
    const [a, b] = await Promise.all([
      call('/v1/files/notes/shared.md', { method: 'PUT', headers: { 'if-match': baseEtag as string }, body: 'from Alice' }),
      call('/v1/files/notes/shared.md', { method: 'PUT', headers: { 'if-match': baseEtag as string }, body: 'from Bob' }),
    ])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    const files = (await (await call('/v1/files')).json()) as { files: { path: string }[] }
    expect(files.files).toHaveLength(2)
    const names = files.files.map((file) => file.path)
    const conflict = names.find((name) => name.includes('(conflict'))
    const canonical = names.find((name) => !name.includes('(conflict'))
    expect(conflict).toBeDefined()
    expect(canonical).toBe('notes/shared.md')
    const onDisk = await readFile(join(dir, canonical as string), 'utf8')
    const copyOnDisk = await readFile(join(dir, conflict as string), 'utf8')
    expect([onDisk, copyOnDisk].sort()).toEqual(['from Alice', 'from Bob'])
    // A client that re-reads the winner can continue editing normally.
    const keptResponse = await call('/v1/files/notes/shared.md')
    expect(keptResponse.status).toBe(200)
    expect(keptResponse.headers.get('etag')).toBeTruthy()
  })

  it('keeps the kept file on a stale write and records where the loser went', async () => {
    const first = await vault.write(path('a.md'), new TextEncoder().encode('kept'), { kind: 'absent' })
    const stale = await vault.write(path('a.md'), new TextEncoder().encode('incoming'), { kind: 'match', etag: 'deadbeef' })
    expect(stale.outcome).toBe('conflict')
    expect(stale.current).toEqual({ path: 'a.md', etag: first.etag })
    expect(stale.path).toMatch(/^a \(conflict .*\)\.md$/)
    expect(await readFile(join(dir, 'a.md'), 'utf8')).toBe('kept')
    expect(await readFile(join(dir, stale.path), 'utf8')).toBe('incoming')
    expect(stale.commit).toBe((await vault.info()).head)
  })

  it('reads the same bytes and stable head after a restart', async () => {
    await vault.write(path('welcome.md'), new TextEncoder().encode('persisted'), { kind: 'absent' })
    const head = (await vault.info()).head
    await vault.idle()
    const reopened = await LocalVault.open({ dir })
    expect((await reopened.info()).head).toBe(head)
    const { bytes, etag } = await reopened.read(path('welcome.md'))
    expect(bytes.toString('utf8')).toBe('persisted')
    expect(etag).toBe((await vault.read(path('welcome.md'))).etag)
    expect(await reopened.list()).toEqual(await vault.list())
  })

  it('rejects path escapes, backslashes and symlinks instead of touching files outside the vault', async () => {
    const outside = join(root, 'outside.md')
    await writeFile(outside, 'do not touch')
    const escapes = ['../outside.md', 'a/../../outside.md', '..\\outside.md', '/etc/passwd', '.git/config']
    for (const candidate of escapes) {
      await expect(vault.read(rawPath(candidate))).rejects.toMatchObject({ status: 400, code: 'invalid_path' })
      await expect(vault.write(rawPath(candidate), new TextEncoder().encode('x'), { kind: 'any' }))
        .rejects.toMatchObject({ status: 400, code: 'invalid_path' })
    }
    try {
      await symlink(outside, join(dir, 'link.md'))
      await expect(vault.read(path('link.md'))).rejects.toMatchObject({ status: 400, code: 'invalid_path' })
      await expect(vault.write(path('link.md'), new TextEncoder().encode('x'), { kind: 'any' }))
        .rejects.toMatchObject({ status: 400, code: 'invalid_path' })
    } catch (error) {
      // Windows needs developer mode for symlinks; the other escape checks still run there.
      if (!(error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'EPERM')) throw error
    }
    expect(await readFile(outside, 'utf8')).toBe('do not touch')
    await start()
    expect((await call('/v1/files/%2E%2E%2Foutside.md')).status).toBe(400)
    expect(await readFile(outside, 'utf8')).toBe('do not touch')
  })

  it('refuses multi-file operations explicitly rather than corrupting files', async () => {
    await vault.write(path('folder/a.md'), new TextEncoder().encode('a'), { kind: 'absent' })
    const before = await readFile(join(dir, 'folder', 'a.md'), 'utf8')
    await expect(vault.renameFolder(path('folder'), path('other'))).rejects.toMatchObject({ status: 501, code: 'not_implemented' })
    await expect(vault.deleteFolder(path('folder'))).rejects.toMatchObject({ status: 501, code: 'not_implemented' })
    await expect(vault.rename(path('folder/a.md'), path('b.md'), { rewriteLinks: true }))
      .rejects.toMatchObject({ status: 501, code: 'not_implemented' })
    expect(await readFile(join(dir, 'folder', 'a.md'), 'utf8')).toBe(before)
  })

  it('moves a single file atomically and reports controlled sync/diff semantics', async () => {
    const written = await vault.write(path('a.md'), new TextEncoder().encode('move me'), { kind: 'absent' })
    const renamed = await vault.rename(path('a.md'), path('nested/b.md'))
    expect(renamed.path).toBe('nested/b.md')
    expect(renamed.etag).toBe(written.etag)
    expect(await readFile(join(dir, 'nested', 'b.md'), 'utf8')).toBe('move me')
    expect(await vault.diff(written.commit, renamed.commit)).toEqual(['a.md', 'nested/b.md'])
    expect(await vault.changesSince(written.commit, 10)).toEqual([
      { kind: 'delete', path: path('a.md') },
      { kind: 'upsert', path: path('nested/b.md') },
    ])
    expect(await vault.changesSince(renamed.commit, 10)).toEqual([])
    expect(await vault.changesSince('unknown-head', 10)).toBeNull()
    expect(await vault.syncNow()).toEqual({ head: renamed.commit, pulled: true, pushed: true })
    await vault.flushAndPush()
    expect((await vault.info()).head).toBe(renamed.commit)
  })

  it('supports search and preconditioned deletes', async () => {
    await vault.write(path('hello.md'), new TextEncoder().encode('# Hello\n\nHeron notes\n'), { kind: 'absent' })
    const found = await vault.search('heron', 10)
    expect(found.results).toHaveLength(1)
    expect(found.results[0]?.matches[0]?.line).toBe(3)
    const { etag } = await vault.read(path('hello.md'))
    await expect(vault.remove(path('hello.md'), 'stale')).rejects.toBeInstanceOf(VaultError)
    const deleted = await vault.remove(path('hello.md'), etag)
    expect(deleted.path).toBe('hello.md')
    await expect(vault.read(path('hello.md'))).rejects.toMatchObject({ status: 404 })
  })
})
