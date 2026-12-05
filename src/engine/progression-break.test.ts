import { describe, expect, it } from 'vitest'
import { evaluateExercise, isDeloadDue, targetsFor } from './progression'
import { buildPrescription, newProgram } from './plan'
import type { ExerciseState, LoggedExercise, Profile } from '../types'

const prof = { goal: 'mass', experience: 'intermediate', barbellStepKg: 2.5, dumbbellStepKg: 2, machineStepKg: 5 } as unknown as Profile
const p = buildPrescription('squat', prof)
const logged = (w: number, n: number, reps: number, pain = false) =>
  ({ exerciseId: 'squat', prescription: p, skipped: false, pain, plannedSets: n, sets: Array.from({ length: n }, () => ({ targetWeightKg: w, targetReps: reps, weightKg: w, reps, done: true })) }) as LoggedExercise
const state = (lastDoneAt: string) =>
  ({ exerciseId: 'squat', weightKg: 100, repTarget: 8, type: 'double', failStreak: 0, resetCount: 0, skipStreak: 0, painStreak: 0, lastDoneAt }) as ExerciseState
const DAY = 86_400_000

describe('прогрессия: перерыв и разгрузка', () => {
  it('после 8 недель перерыва разгрузка не возвращает сразу старый вес', () => {
    const now = new Date('2026-12-05T10:00:00Z')
    const prog = newProgram(prof, [{ label: 'A', exercises: [p] }], 'fb3', new Date(now.getTime() - 70 * DAY))
    expect(isDeloadDue(prog, now)).toBe(true)
    const st = state(new Date(now.getTime() - 60 * DAY).toISOString())
    const t1 = targetsFor(st, p, prof, true, now)
    const r1 = evaluateExercise(logged(t1.weightKg!, t1.sets, t1.reps), st, prof, { isDeload: true, now })
    expect(r1.state.weightKg).toBe(70)
    expect(targetsFor(r1.state, p, prof, false, new Date(now.getTime() + 7 * DAY)).weightKg).toBe(70)
  })

  it('боль в разгрузку снижает рабочий вес на 20 %, а не на 30 %', () => {
    const now = new Date('2026-12-05T10:00:00Z')
    const st = state(now.toISOString())
    const t = targetsFor(st, p, prof, true, now)
    const r = evaluateExercise(logged(t.weightKg!, t.sets, t.reps, true), st, prof, { isDeload: true, now })
    expect(r.state.weightKg).toBe(80)
  })
})
