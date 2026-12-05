import { collection, doc, getDocs, query, serverTimestamp, Timestamp, where, writeBatch } from 'firebase/firestore'
import Dexie, { type Table, type Transaction } from 'dexie'
import { db } from './db'
import { auth, fs } from './firebase'

/*
 * Синхронизация «телефон ↔ облако».
 * Главная копия — на телефоне (Dexie/IndexedDB): всё работает без интернета.
 * Каждое изменение помечается как «ждёт отправки» (список в localStorage — переживает перезапуск),
 * при наличии интернета уходит в Firestore: users/{uid}/{таблица}/{ключ} = { json, ts, deleted }.
 * При входе и при открытии приложения подтягиваем из облака то, что новее.
 */

const TABLES = ['profile', 'program', 'states', 'workouts', 'checkins', 'body'] as const
type TableName = (typeof TABLES)[number]

const PENDING_KEY = 'podhod.sync.pending'
const LAST_PULL_KEY = 'podhod.sync.lastPull'
const UID_KEY = 'podhod.sync.uid'
const LAST_OK_KEY = 'podhod.sync.lastOk'
/** uid, для которого хоть раз успешно забрали данные из облака */
const PULLED_KEY = 'podhod.sync.pulledOnce'

/** Транзакции, которыми записываем данные ИЗ облака: их не нужно отправлять обратно */
const remoteTx = new WeakSet<object>()
/** Запас на расхождение часов между устройствами при «забрать новее, чем…» */
const PULL_OVERLAP_MS = 10 * 60_000
let timer: ReturnType<typeof setTimeout> | null = null
let flushing: Promise<void> | null = null
let flushAgain = false
const listeners = new Set<() => void>()

export interface SyncStatus {
  pending: number
  lastOk: string | null
  error: string | null
  busy: boolean
}
let status: SyncStatus = { pending: Object.keys(readPending()).length, lastOk: localStorage.getItem(LAST_OK_KEY), error: null, busy: false }

export function getSyncStatus() {
  return status
}
export function onSyncStatus(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function setStatus(p: Partial<SyncStatus>) {
  status = { ...status, ...p }
  listeners.forEach((f) => f())
}

/**
 * Ждущие отправки записи: «таблица/ключ» → номер правки.
 * Номер растёт при каждом изменении записи. После отправки запись убирается из списка,
 * только если за время отправки её больше не меняли — иначе более новая правка потерялась бы.
 */
type Pending = Record<string, number>

function readPending(): Pending {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '{}')
    // старый формат — просто список ключей
    if (Array.isArray(v)) return Object.fromEntries(v.map((k: string) => [k, 1]))
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}
function writePending(p: Pending) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(p))
  setStatus({ pending: Object.keys(p).length })
}

function mark(table: TableName, key: unknown) {
  if (key == null) return
  const k = `${table}/${String(key)}`
  const p = readPending()
  p[k] = (p[k] ?? 0) + 1
  writePending(p)
  schedule()
}

function isRemote(tx: Transaction | undefined): boolean {
  for (let t = tx as (Transaction & { parent?: Transaction }) | undefined; t; t = t.parent) if (remoteTx.has(t)) return true
  return false
}

/**
 * Пометить изменённую запись. Помечаем дважды: сразу (чтобы загрузка из облака,
 * идущая в этот момент, её не затёрла) и после сохранения (чтобы отправка, прочитавшая
 * запись до сохранения, не сняла пометку — номер правки изменится, и запись уйдёт ещё раз).
 */
function markAfterCommit(table: TableName, key: unknown, tx: Transaction) {
  if (key == null || isRemote(tx)) return
  mark(table, key)
  tx.on('complete', () => mark(table, key))
}

function schedule(ms = 1500) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void flush(), ms)
}

function tableOf(name: TableName): Table {
  return db[name] as unknown as Table
}

/** Подписка на изменения таблиц — вызывается один раз при старте */
export function installSyncHooks() {
  for (const name of TABLES) {
    const t = tableOf(name)
    const keyPath = t.schema.primKey.keyPath as string
    t.hook('creating', (pk, obj, tx) => markAfterCommit(name, pk ?? (obj as Record<string, unknown>)[keyPath], tx))
    t.hook('updating', (_m, pk, _obj, tx) => markAfterCommit(name, pk, tx))
    t.hook('deleting', (pk, _obj, tx) => markAfterCommit(name, pk, tx))
  }
  window.addEventListener('online', () => schedule(200))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
    else void pull()
  })
}

/** Отправить ожидающие изменения в облако */
export async function flush(): Promise<void> {
  if (flushing) {
    // отправка уже идёт — после неё отправим и то, что изменилось за это время
    flushAgain = true
    return flushing
  }
  const user = auth.currentUser
  if (!user || !navigator.onLine) return
  // пока ни разу не забрали данные этого аккаунта из облака — ничего не отправляем, чтобы не затереть их
  if (localStorage.getItem(PULLED_KEY) !== user.uid) return
  const snapshot = readPending()
  const list = Object.keys(snapshot)
  if (!list.length) return
  flushing = (async () => {
    setStatus({ busy: true })
    let failed = false
    try {
      for (let i = 0; i < list.length; i += 400) {
        const chunk = list.slice(i, i + 400)
        const batch = writeBatch(fs)
        for (const k of chunk) {
          const slash = k.indexOf('/')
          const table = k.slice(0, slash) as TableName
          const id = k.slice(slash + 1)
          const row = await tableOf(table).get(id)
          const ref = doc(fs, 'users', user.uid, table, id)
          // время ставит сервер: часы на телефонах могут расходиться
          batch.set(ref, row ? { json: JSON.stringify(row), ts: serverTimestamp(), deleted: false } : { json: '', ts: serverTimestamp(), deleted: true })
        }
        await batch.commit()
        // убираем отправленное, но только если запись не меняли, пока шла отправка
        const now = readPending()
        for (const k of chunk) if (now[k] === snapshot[k]) delete now[k]
        writePending(now)
      }
      const now = new Date().toISOString()
      localStorage.setItem(LAST_OK_KEY, now)
      setStatus({ lastOk: now, error: null })
    } catch (e) {
      failed = true
      setStatus({ error: friendlyError(e) })
      schedule(20_000)
    } finally {
      setStatus({ busy: false })
      flushing = null
      const more = flushAgain || Object.keys(readPending()).length > 0
      flushAgain = false
      if (more && !failed) schedule(300)
    }
  })()
  return flushing
}

/** Время записи в облаке в мс. Старые записи хранили число (часы телефона), новые — время сервера. */
function tsOf(v: unknown): number {
  if (typeof v === 'number') return v
  if (v instanceof Timestamp) return v.toMillis()
  const m = (v as { toMillis?: () => number } | null)?.toMillis
  return typeof m === 'function' ? m.call(v) : 0
}

/** Хоть раз успешно забирали данные этого аккаунта из облака на этом телефоне */
export function hasPulledOnce(): boolean {
  const uid = auth.currentUser?.uid
  return !!uid && localStorage.getItem(PULLED_KEY) === uid
}

/**
 * Забрать из облака то, что изменилось с прошлого раза. Локальные неотправленные правки важнее.
 * ok = false — загрузка не удалась (нет сети, ошибка облака); это НЕ то же самое, что «в облаке пусто».
 */
export async function pull(full = false): Promise<{ applied: number; ok: boolean }> {
  const user = auth.currentUser
  if (!user || !navigator.onLine) {
    if (user) setStatus({ error: 'Нет интернета' })
    return { applied: 0, ok: false }
  }
  const lastPull = full ? 0 : Number(localStorage.getItem(LAST_PULL_KEY) ?? 0)
  // берём с запасом: часы на другом устройстве могут отставать; повторно полученное просто перезапишется тем же
  const since = lastPull ? Math.max(1, lastPull - PULL_OVERLAP_MS) : 0
  let maxTs = lastPull
  let applied = 0
  let ok = false
  setStatus({ busy: true })
  let failed: unknown = null
  try {
    for (const name of TABLES) {
      const col = collection(fs, 'users', user.uid, name)
      const docs: { id: string; v: { json: string; ts: unknown; deleted: boolean } }[] = []
      try {
        // старые записи хранят время числом, новые — временем сервера; Firestore сравнивает их раздельно
        const snaps = since
          ? await Promise.all([getDocs(query(col, where('ts', '>', Timestamp.fromMillis(since)))), getDocs(query(col, where('ts', '>', since)))])
          : [await getDocs(col)]
        const seen = new Set<string>()
        for (const snap of snaps)
          snap.forEach((d) => {
            if (seen.has(d.id)) return
            seen.add(d.id)
            const v = d.data() as { json: string; ts: unknown; deleted: boolean }
            maxTs = Math.max(maxTs, tsOf(v.ts))
            docs.push({ id: d.id, v })
          })
      } catch (e) {
        // одна таблица не прочиталась — остальные всё равно забираем, а эту повторим позже
        failed = e
        continue
      }
      if (docs.length) {
        await db.transaction('rw', tableOf(name), async () => {
          remoteTx.add(Dexie.currentTransaction as object)
          // какие записи изменены на телефоне — смотрим только сейчас, внутри записи:
          // всё, что человек успел поменять, пока шёл запрос в облако, важнее облачной копии
          const pending = readPending()
          const fresh = docs.filter((d) => !(`${name}/${d.id}` in pending))
          const puts = fresh.filter((d) => !d.v.deleted).map((d) => JSON.parse(d.v.json))
          const dels = fresh.filter((d) => d.v.deleted).map((d) => d.id)
          if (puts.length) await tableOf(name).bulkPut(puts)
          if (dels.length) await tableOf(name).bulkDelete(dels)
          applied += puts.length + dels.length
        })
      }
    }
    if (failed) {
      // отметку «забрали до…» не двигаем, чтобы ничего не пропустить; пробуем ещё раз через 20 с
      setTimeout(() => void pull(full), 20_000)
      throw failed
    }
    localStorage.setItem(LAST_PULL_KEY, String(maxTs))
    localStorage.setItem(PULLED_KEY, user.uid)
    ok = true
    setStatus({ error: null })
  } catch (e) {
    setStatus({ error: friendlyError(e) })
  } finally {
    setStatus({ busy: false })
  }
  return { applied, ok }
}

/** Пометить все локальные записи на отправку (при первом входе с телефона, где уже были данные) */
export async function markAll() {
  const p = readPending()
  for (const name of TABLES) {
    const keys = await tableOf(name).toCollection().primaryKeys()
    keys.forEach((k) => {
      const key = `${name}/${String(k)}`
      p[key] = (p[key] ?? 0) + 1
    })
  }
  writePending(p)
  schedule(300)
}

/**
 * Вызывается после входа. Если на этом телефоне были данные другого аккаунта — стираем их.
 * Если в облаке пусто, а на телефоне есть данные (были до появления аккаунтов) — загружаем их в облако.
 */
export async function onSignedIn(uid: string) {
  const prev = localStorage.getItem(UID_KEY)
  if (prev && prev !== uid) await wipeLocal()
  localStorage.setItem(UID_KEY, uid)
  if (localStorage.getItem(PULLED_KEY) !== uid) {
    // первая загрузка на этом телефоне: полная. Пока она не удалась, ничего в облако не заливаем —
    // иначе пустой/новый телефон затёр бы облачные данные
    const r = await pull(true)
    if (!r.ok) return
    const localCount = (await Promise.all(TABLES.map((n) => tableOf(n).count()))).reduce((a, b) => a + b, 0)
    if (r.applied === 0 && localCount > 0) await markAll()
  } else {
    await pull()
  }
  await flush()
}

export async function wipeLocal() {
  // clear() не вызывает пометки — стирание с телефона в облако не уходит
  await Promise.all(TABLES.map((n) => tableOf(n).clear()))
  for (const k of [PENDING_KEY, LAST_PULL_KEY, UID_KEY, LAST_OK_KEY, PULLED_KEY]) localStorage.removeItem(k)
  setStatus({ pending: 0, lastOk: null, error: null })
}

function friendlyError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  if (code.includes('permission-denied')) return 'Облако отказало в доступе — проверь правила Firestore'
  if (code.includes('unavailable')) return 'Нет связи с облаком, попробую позже'
  if (code.includes('not-found')) return 'База Firestore не создана в проекте'
  return (e as Error)?.message ?? 'Ошибка синхронизации'
}
