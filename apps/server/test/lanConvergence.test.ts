import { readFile } from 'node:fs/promises'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocket as NodeWebSocket } from 'ws'
import * as Y from 'yjs'
import { CollabProvider, type SocketLike } from '../../../packages/collab-client/src/collabProvider.ts'
import { type CollabTicketResponse, type ListResponse } from '../../../packages/protocol/src/index.ts'
import { ChangeEmitter } from '../src/changeEmitter.ts'
import { closeVaultServer, createVaultServer } from '../src/server.ts'
import { LocalDiskStore } from '../src/store.ts'
import type { Vault } from '../src/vault.ts'
import { codec, settle } from './collabHelpers.ts'
import { createFixture, type Fixture } from './helpers.ts'

// Two real websockets on one note: they converge on concurrent edits, and a client that edits
// with its link down catches up when it comes back. Nothing here talks to the desktop clone;
// the file is read where the server writes it.

const TOKEN = 'test-token-0123456789'
const NOTE = 'projects/alpha.md'
/** What the fixture starts with; a conflict copy or a lost note would change this. */
const SEED_FILES = ['attachments/pixel.bin', 'projects/alpha.md', 'welcome.md']

let fixture: Fixture
let vault: Vault
let server: Server
let origin: string
let providers: CollabProvider[]

beforeEach(async () => {
  fixture = await createFixture()
  vault = await fixture.openVault({ fetchIntervalMs: 0 })
  providers = []
  server = await createVaultServer({
    vault,
    store: new LocalDiskStore(join(fixture.root, 'server', 'state')),
    token: TOKEN,
    maxBodyBytes: 1024 * 1024,
    collab: { policy: { idleMs: 30, maxWaitMs: 5_000 }, lingerMs: 10 },
    changes: new ChangeEmitter(),
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterEach(async () => {
  for (const provider of providers) provider.destroy()
  await closeVaultServer(server)
  await vault.idle()
  await settle(20)
  await fixture.cleanup()
})

/** Every request goes to the server this test started on loopback, with the test token. */
function call(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = { ...init.headers, authorization: `Bearer ${TOKEN}` }
  return fetch(new URL(path, origin), { ...init, headers })
}

function socketUrl(path: string, query = ''): string {
  return `${origin.replace('http', 'ws')}${path}${query}`
}

async function docIdOf(path: string): Promise<string> {
  const { files } = (await (await call('/v1/files')).json()) as ListResponse
  return files.find((file) => file.path === path)?.docId ?? ''
}

async function ticketFor(docId: string): Promise<CollabTicketResponse> {
  const response = await call('/v1/collab/tickets', { method: 'POST', body: JSON.stringify({ docId, access: 'write' }) })
  return (await response.json()) as CollabTicketResponse
}

/** The note as the server last wrote it: the bytes on disk, not a view through git. */
function savedNote(): Promise<string> {
  return readFile(join(fixture.vaultDir, NOTE), 'utf8')
}

/** Every path the vault holds; a conflict copy or a dropped note would show up here. */
async function notePaths(): Promise<string[]> {
  const { files } = (await (await call('/v1/files')).json()) as ListResponse
  return files.map((file) => file.path).sort()
}

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

function heading(doc: Y.Doc): Y.XmlText {
  return doc.getXmlFragment('blocks').createTreeWalker((node) => node instanceof Y.XmlText).next().value as Y.XmlText
}

/** Waits until every one of the documents renders the same markdown. */
async function converged(...docs: Y.Doc[]): Promise<void> {
  await expect
    .poll(() => new Set(docs.map((doc) => codec.read(doc))).size, { timeout: 5_000 })
    .toBe(1)
}

/**
 * One browser-style client: a real websocket to the collaboration route, fetched with a fresh
 * ticket every time it connects, whose link can be cut and brought back as on a flaky LAN.
 */
class LanClient {
  readonly doc = new Y.Doc()
  readonly provider: CollabProvider
  readonly sockets: NodeWebSocket[] = []
  private reachable = true
  private readonly waiting: Array<() => void> = []

  constructor(docId: string) {
    this.provider = new CollabProvider({
      doc: this.doc,
      retryMs: 1,
      openSocket: async () => {
        // While the link is down the next attempt waits here instead of failing.
        while (!this.reachable) await new Promise<void>((resolve) => this.waiting.push(resolve))
        const issued = await ticketFor(docId)
        const socket = new NodeWebSocket(socketUrl(issued.path, `?ticket=${issued.ticket}`))
        this.sockets.push(socket)
        return socket as unknown as SocketLike
      },
    })
    providers.push(this.provider)
  }

  /** Resolves once the document has arrived over the wire. */
  joined(): Promise<void> {
    return this.provider.whenSynced()
  }

  /** Drops the connection: nothing goes out, and the reconnect attempts wait. */
  cut(): void {
    this.reachable = false
    this.sockets.at(-1)?.close()
  }

  /** Lets the next attempt through; the provider reconnects on its own. */
  restore(): void {
    this.reachable = true
    for (const resume of this.waiting.splice(0)) resume()
  }
}

/** Opens a client on `path` and waits until it holds the document. */
async function joinNote(path = NOTE): Promise<LanClient> {
  const client = new LanClient(await docIdOf(path))
  await client.joined()
  return client
}

function conflictCopyIn(doc: Y.Doc): unknown {
  return doc.getMap<string>('meta').get('conflictCopy')
}

describe('two websocket clients editing one note', () => {
  it('converges edits at different positions, saves both and writes no conflict copy', async () => {
    const ada = await joinNote()
    const luca = await joinNote()

    // Both hold a live websocket to the collaboration route.
    expect(ada.sockets[0]).toBeInstanceOf(NodeWebSocket)
    expect(luca.sockets[0]).toBeInstanceOf(NodeWebSocket)
    expect(ada.sockets[0].readyState).toBe(NodeWebSocket.OPEN)
    expect(luca.sockets[0].readyState).toBe(NodeWebSocket.OPEN)

    // Concurrent, at different offsets of the same line: neither sees the other first.
    heading(ada.doc).insert(0, 'Ada: ')
    heading(luca.doc).insert(heading(luca.doc).length, ' :Luca')
    await converged(ada.doc, luca.doc)

    const merged = codec.read(ada.doc)
    expect(merged).toBe(codec.read(luca.doc))
    expect(merged).toContain('# Ada: Alpha :Luca')
    // Each edit exactly once: nothing duplicated, nothing dropped.
    expect(occurrences(merged, 'Ada: ')).toBe(1)
    expect(occurrences(merged, ' :Luca')).toBe(1)

    await expect.poll(savedNote, { timeout: 5_000 }).toContain('# Ada: Alpha :Luca')
    const saved = await savedNote()
    expect(occurrences(saved, 'Ada: ')).toBe(1)
    expect(occurrences(saved, ' :Luca')).toBe(1)
    expect(saved).toBe(merged)

    // No conflict copy: the file list is still the fixture's, and no client was told of one.
    expect(await notePaths()).toEqual(SEED_FILES)
    expect(conflictCopyIn(ada.doc)).toBeUndefined()
    expect(conflictCopyIn(luca.doc)).toBeUndefined()
    expect(ada.provider.status).toBe('synced')
    expect(luca.provider.status).toBe('synced')
  })

  it('converges a client that edits while its link is down, and saves both edits once it is back', async () => {
    const ada = await joinNote()
    const luca = await joinNote()

    ada.cut()
    await expect.poll(() => ada.provider.status, { timeout: 5_000 }).toBe('offline')

    heading(ada.doc).insert(0, 'Offline: ')
    heading(luca.doc).insert(heading(luca.doc).length, ' online')

    // The online side reaches the file; the offline side's edit has not left its machine.
    await expect.poll(savedNote, { timeout: 5_000 }).toContain(' online')
    expect(await savedNote()).not.toContain('Offline: ')
    expect(codec.read(ada.doc)).toContain('Offline: ')
    expect(codec.read(luca.doc)).not.toContain('Offline: ')

    const back = ada.provider.whenSynced()
    ada.restore()
    await back
    expect(ada.sockets.length).toBeGreaterThan(1)
    expect(ada.sockets.at(-1)?.readyState).toBe(NodeWebSocket.OPEN)
    await converged(ada.doc, luca.doc)

    const merged = codec.read(ada.doc)
    expect(merged).toBe(codec.read(luca.doc))
    expect(merged).toContain('# Offline: Alpha online')
    expect(occurrences(merged, 'Offline: ')).toBe(1)
    expect(occurrences(merged, ' online')).toBe(1)

    await expect.poll(savedNote, { timeout: 5_000 }).toContain('# Offline: Alpha online')
    const saved = await savedNote()
    expect(occurrences(saved, 'Offline: ')).toBe(1)
    expect(occurrences(saved, ' online')).toBe(1)
    expect(saved).toBe(merged)

    expect(await notePaths()).toEqual(SEED_FILES)
    expect(conflictCopyIn(ada.doc)).toBeUndefined()
    expect(conflictCopyIn(luca.doc)).toBeUndefined()
    expect(ada.provider.status).toBe('synced')
    expect(luca.provider.status).toBe('synced')
  })
})
