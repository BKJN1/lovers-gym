import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// --- окружение браузера, которого нет в node ---
const store = new Map<string, string>([['podhod.sync.pulledOnce', 'u1']])
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
})
vi.stubGlobal('window', { addEventListener: () => undefined })
vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible' })
vi.stubGlobal('navigator', { onLine: true })

// --- подменённое облако: запоминает, что в него записали; запись можно «задержать» ---
const cloud = new Map<string, { json: string; ts: number; deleted: boolean }>()
let commitGate: Promise<void> | null = null
vi.mock('./firebase', () => ({ auth: { currentUser: { uid: 'u1' } }, fs: {} }))
vi.mock('firebase/firestore', () => ({
  serverTimestamp: () => Date.now(),
  Timestamp: class { static fromMillis(n: number) { return n } },
  doc: (_fs: unknown, ...path: string[]) => path.join('/'),
  collection: () => null,
  query: () => null,
  where: () => null,
  getDocs: async () => ({ forEach: () => undefined }),
  writeBatch: () => {
    const ops: [string, { json: string; ts: number; deleted: boolean }][] = []
    return {
      set: (ref: string, v: { json: string; ts: number; deleted: boolean }) => void ops.push([ref, v]),
      commit: async () => {
        if (commitGate) await commitGate
        for (const [ref, v] of ops) cloud.set(ref, v)
      },
    }
  },
}))

const { db } = await import('./db')
const sync = await import('./sync')

const W = { id: 'w1', dayLabel: 'A', dayIdx: 0, startedAt: '2026-12-05T10:00:00Z', isDeload: false, breakFactor: 1, exercises: [{ exerciseId: 'ohp' }] }
const cloudExercise = () => JSON.parse(cloud.get('users/u1/workouts/w1')!.json).exercises[0].exerciseId

describe('синхронизация', () => {
  beforeAll(() => sync.installSyncHooks())

  it('правка, сделанная во время отправки, не теряется и уходит следующей отправкой', async () => {
    await db.workouts.put(W as never)
    await vi.waitFor(() => expect(Object.keys(JSON.parse(store.get('podhod.sync.pending')!))).toContain('workouts/w1'))

    // первая отправка «зависла» в сети…
    let release!: () => void
    commitGate = new Promise((r) => (release = r))
    const first = sync.flush()
    await new Promise((r) => setTimeout(r, 20))

    // …а в это время упражнение заменили (как «Нет в зале»)
    await db.workouts.update('w1', { exercises: [{ exerciseId: 'db_press' }] } as never)
    await new Promise((r) => setTimeout(r, 20))

    release()
    commitGate = null
    await first
    // в облако ушла старая версия, но запись осталась в очереди
    expect(cloudExercise()).toBe('ohp')
    expect(sync.getSyncStatus().pending).toBe(1)

    // повторная отправка запускается сама и доставляет новую версию
    await vi.waitFor(() => expect(cloudExercise()).toBe('db_press'), { timeout: 3000 })
    await vi.waitFor(() => expect(sync.getSyncStatus().pending).toBe(0), { timeout: 3000 })
  })
})
