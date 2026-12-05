import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
})
vi.stubGlobal('navigator', { onLine: false })

const { db } = await import('./db')
const { startWorkout, finishWorkout, updateWorkout } = await import('./actions')
const { buildDays, newProgram } = await import('./engine/plan')

describe('двойной тап', () => {
  it('двойной «Начать» создаёт одну тренировку, двойное «Готово» считает прогрессию один раз', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const profile: any = { id: 'me', name: '', sex: 'male', age: 30, heightCm: 180, weightKg: 80, goal: 'mass', experience: 'novice', barbellStepKg: 2.5, dumbbellStepKg: 2, machineStepKg: 5, checkinHour: 21, createdAt: '' }
    await db.profile.put(profile)
    await db.program.put(newProgram(profile, buildDays('fb3', profile), 'fb3'))

    const [a, b] = await Promise.all([startWorkout(), startWorkout()])
    expect(b).toBe(a)
    expect(await db.workouts.count()).toBe(1)

    await updateWorkout(a, (w) => {
      for (const e of w.exercises) for (const s of e.sets) Object.assign(s, { done: true, weightKg: 50, reps: 12 })
    })
    const first = (await db.workouts.get(a))!.exercises[0].exerciseId
    await Promise.all([finishWorkout(a), finishWorkout(a)])
    const once = { state: await db.states.get(first), next: (await db.program.get('active'))!.nextDayIdx }
    expect(once.next).toBe(1)

    // ещё одно «Готово» по уже завершённой тренировке ничего не меняет
    await finishWorkout(a)
    expect(await db.states.get(first)).toEqual(once.state)
    expect((await db.program.get('active'))!.nextDayIdx).toBe(1)
  })
})
