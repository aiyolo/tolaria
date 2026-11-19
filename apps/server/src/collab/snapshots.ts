import type { DocId } from '../docIndex.ts'
import type { BlobStore } from '../store.ts'

/**
 * A live document outlives a restart as a snapshot: the Yjs state, plus the file version it
 * was in step with. Keeping the Yjs state (instead of rebuilding from markdown) matters for
 * clients that reconnect: their copy and the server's must share one history to merge.
 */
export interface Snapshot {
  state: Uint8Array
  /** The markdown file the document was last in step with, and its etag. */
  base: { markdown: string; revision: string }
}

const SNAPSHOT_VERSION = 1

function stateKey(docId: DocId): string {
  return `collab/${docId}/state.bin`
}

function baseKey(docId: DocId): string {
  return `collab/${docId}/base.json`
}

function parseBase(bytes: Uint8Array): Snapshot['base'] | null {
  try {
    const { version, markdown, revision } = JSON.parse(Buffer.from(bytes).toString('utf8')) as Record<string, unknown>
    if (version !== SNAPSHOT_VERSION || typeof markdown !== 'string' || typeof revision !== 'string') return null
    return { markdown, revision }
  } catch {
    return null
  }
}

export class SnapshotStore {
  private readonly store: BlobStore

  constructor(store: BlobStore) {
    this.store = store
  }

  /** Loads an atomic snapshot, or the legacy pair. Corruption must not silently discard history. */
  async load(docId: DocId): Promise<Snapshot | null> {
    const combined = await this.store.get(`collab/${docId}/snapshot.json`)
    if (combined) {
      try {
        const value = JSON.parse(Buffer.from(combined).toString('utf8')) as Record<string, unknown>
        if (value.version !== SNAPSHOT_VERSION || typeof value.markdown !== 'string' ||
            typeof value.revision !== 'string' || typeof value.state !== 'string' ||
            !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.state)) throw new Error('invalid snapshot')
        return { state: new Uint8Array(Buffer.from(value.state, 'base64')), base: { markdown: value.markdown, revision: value.revision } }
      } catch {
        throw new Error(`collab: invalid snapshot for ${docId}`)
      }
    }
    const [state, base] = await Promise.all([this.store.get(stateKey(docId)), this.store.get(baseKey(docId))])
    if (!state && !base) return null
    const parsed = base ? parseBase(base) : null
    if (!state || !parsed) throw new Error(`collab: incomplete legacy snapshot for ${docId}`)
    return { state, base: parsed }
  }

  async save(docId: DocId, { state, base }: Snapshot): Promise<void> {
    await this.store.put(`collab/${docId}/snapshot.json`, Buffer.from(JSON.stringify({
      version: SNAPSHOT_VERSION, ...base, state: Buffer.from(state).toString('base64'),
    })))
  }

  async delete(docId: DocId): Promise<void> {
    await Promise.all([this.store.delete(`collab/${docId}/snapshot.json`), this.store.delete(stateKey(docId)), this.store.delete(baseKey(docId))])
  }
}
