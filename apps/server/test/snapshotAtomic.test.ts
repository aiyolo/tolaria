import { describe, expect, it } from 'vitest'
import { SnapshotStore } from '../src/collab/snapshots.ts'
import type { BlobStore } from '../src/store.ts'

class MemoryStore implements BlobStore {
  values = new Map<string, Uint8Array>()
  async get(key: string): Promise<Uint8Array | null> { return this.values.get(key) ?? null }
  async put(key: string, bytes: Uint8Array): Promise<void> { this.values.set(key, bytes) }
  async delete(key: string): Promise<void> { this.values.delete(key) }
  async list(prefix: string): Promise<string[]> { return [...this.values.keys()].filter((key) => key.startsWith(prefix)) }
}

describe('collaboration snapshots', () => {
  it('persists Yjs state and base together as one atomic blob', async () => {
    const store = new MemoryStore()
    const snapshots = new SnapshotStore(store)
    const snapshot = { state: Uint8Array.from([1, 2, 3]), base: { markdown: 'hello', revision: 'rev' } }
    await snapshots.save('doc', snapshot)
    expect(store.values.size).toBe(1)
    expect(await snapshots.load('doc')).toEqual(snapshot)
  })
  it('rejects a corrupted snapshot instead of silently rebuilding history', async () => {
    const store = new MemoryStore()
    await store.put('collab/doc/snapshot.json', Buffer.from('broken'))
    await expect(new SnapshotStore(store).load('doc')).rejects.toThrow()
  })
})
