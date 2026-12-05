import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
const store = new Map<string, string>([['podhod.sync.pulledOnce', 'u1']])
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k) })
vi.stubGlobal('window', { addEventListener: () => undefined })
vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible' })
vi.stubGlobal('navigator', { onLine: true })
const cloud = new Map<string, any>()
let getGate: Promise<void> | null = null
vi.mock('./firebase', () => ({ auth: { currentUser: { uid: 'u1' } }, fs: {} }))
vi.mock('firebase/firestore', () => ({
  serverTimestamp: () => Date.now(),
  Timestamp: class { static fromMillis(n: number) { return n } },
  doc: (_fs: unknown, ...path: string[]) => path.join('/'),
  collection: (_fs: unknown, ...path: string[]) => path.join('/'),
  query: (c: string) => c, where: () => null,
  getDocs: async (col: string) => {
    if (col.endsWith('workouts') && getGate) await getGate
    const docs = [...cloud].filter(([k]) => k.startsWith(col + '/'))
    return { forEach: (f: any) => docs.forEach(([k, v]) => f({ id: k.slice(col.length + 1), data: () => v })) }
  },
  writeBatch: () => { const ops: any[] = []; return { set: (r: string, v: any) => void ops.push([r, v]), commit: async () => { for (const [r, v] of ops) cloud.set(r, v) } } },
}))
const { db } = await import('./db')
const sync = await import('./sync')
const { updateWorkout } = await import('./actions')

describe('синхронизация: загрузка из облака', () => {
  it('отметка подхода во время загрузки из облака не затирается', async () => {
    sync.installSyncHooks()
    await db.workouts.put({ id: 'w1', dayLabel: 'A', dayIdx: 0, startedAt: 'x', endedAt: null, isDeload: false, breakFactor: 1, exercises: [{ exerciseId: 'a', sets: [{ done: false }] }] } as any)
    await new Promise((r) => setTimeout(r, 30))
    await sync.flush()
    expect(cloud.has('users/u1/workouts/w1')).toBe(true)
    let release!: () => void
    getGate = new Promise((r) => (release = r))
    const p = sync.pull()
    await new Promise((r) => setTimeout(r, 30))
    await updateWorkout('w1', (w) => { w.exercises[0].sets[0].done = true })
    await new Promise((r) => setTimeout(r, 30))
    release(); getGate = null
    await p
    const local = await db.workouts.get('w1')
    expect(local!.exercises[0].sets[0].done, 'local after pull').toBe(true)
    await sync.flush()
    expect(JSON.parse(cloud.get('users/u1/workouts/w1').json).exercises[0].sets[0].done, 'cloud').toBe(true)
  })
})
