import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
})
vi.stubGlobal('window', { addEventListener: () => undefined })
vi.stubGlobal('document', { addEventListener: () => undefined, visibilityState: 'visible' })
vi.stubGlobal('navigator', { onLine: true })

type Doc = { json: string; ts: number; deleted: boolean }
const cloud = new Map<string, Doc>()
let offline = false
vi.mock('./firebase', () => ({ auth: { currentUser: { uid: 'u1' } }, fs: {} }))
vi.mock('firebase/firestore', () => ({
  serverTimestamp: () => Date.now(),
  Timestamp: class {
    static fromMillis(n: number) {
      return n
    }
  },
  doc: (_fs: unknown, ...path: string[]) => path.join('/'),
  collection: (_fs: unknown, ...path: string[]) => path.join('/'),
  query: (c: string) => c,
  where: () => null,
  getDocs: async (col: string) => {
    if (offline) throw Object.assign(new Error('offline'), { code: 'unavailable' })
    const docs = [...cloud].filter(([k]) => k.startsWith(col + '/'))
    return { forEach: (f: (d: { id: string; data: () => Doc }) => void) => docs.forEach(([k, v]) => f({ id: k.slice(col.length + 1), data: () => v })) }
  },
  writeBatch: () => {
    const ops: [string, Doc][] = []
    return { set: (r: string, v: Doc) => void ops.push([r, v]), commit: async () => void ops.forEach(([r, v]) => cloud.set(r, v)) }
  },
}))

const { db } = await import('./db')
const sync = await import('./sync')
const put = (t: string, id: string, v: unknown) => cloud.set(`users/u1/${t}/${id}`, { json: JSON.stringify(v), ts: 1000, deleted: false })
const squat = { exerciseId: 'squat', weightKg: 100, repTarget: 8, type: 'double', failStreak: 0, resetCount: 0, skipStreak: 0, painStreak: 0, lastDoneAt: 'x' }

describe('вход на новом телефоне', () => {
  it('пока облако не загрузилось, ничего туда не отправляем; после загрузки данные приходят', async () => {
    put('profile', 'me', { id: 'me', name: 'Real' })
    put('states', 'squat', squat)
    sync.installSyncHooks()

    offline = true
    await sync.onSignedIn('u1')
    expect(sync.hasPulledOnce()).toBe(false)

    // что-то записалось на телефоне — в облако не уходит, облачный вес цел
    await db.states.put({ ...squat, weightKg: null } as never)
    await sync.flush()
    expect(JSON.parse(cloud.get('users/u1/states/squat')!.json).weightKg).toBe(100)

    // связь появилась — повторный вход забирает данные
    offline = false
    await db.states.clear()
    store.set('podhod.sync.pending', '{}')
    await sync.onSignedIn('u1')
    expect(sync.hasPulledOnce()).toBe(true)
    expect((await db.profile.get('me'))?.name).toBe('Real')
    expect((await db.states.get('squat'))?.weightKg).toBe(100)
  })
})
