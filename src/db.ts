import Dexie, { type EntityTable } from 'dexie'
import type { BodyMetric, Checkin, ExerciseState, Profile, Program, Workout } from './types'

/** Всё хранится только на телефоне (IndexedDB). Каждый тап сразу пишется в базу. */
export class GymDB extends Dexie {
  profile!: EntityTable<Profile, 'id'>
  program!: EntityTable<Program, 'id'>
  states!: EntityTable<ExerciseState, 'exerciseId'>
  workouts!: EntityTable<Workout, 'id'>
  checkins!: EntityTable<Checkin, 'date'>
  body!: EntityTable<BodyMetric, 'date'>

  constructor(name = 'podhod') {
    super(name)
    this.version(1).stores({
      profile: 'id',
      program: 'id',
      states: 'exerciseId',
      workouts: 'id, startedAt, endedAt',
      checkins: 'date',
      body: 'date',
    })
  }
}

export const db = new GymDB()

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

/** Локальная дата YYYY-MM-DD */
export function localDate(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

/** Просим браузер не удалять данные (iOS может отказать — тогда спасает экспорт) */
export async function requestPersistence(): Promise<boolean | null> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true
      return await navigator.storage.persist()
    }
  } catch {
    /* ignore */
  }
  return null
}
