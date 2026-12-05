import { describe, expect, it } from 'vitest'
import { buildDays, buildPrescription, initialState, recommendPlans } from './plan'
import { breakFactor, e1rm, evaluateExercise, rateWorkout, roundTo, targetsFor } from './progression'
import { nutritionTargets, statusFromGrams } from './nutrition'
import type { ExerciseState, LoggedExercise, Prescription, Workout } from '../types'

const prof = { goal: 'mass' as const, experience: 'novice' as const, barbellStepKg: 2.5, dumbbellStepKg: 2, machineStepKg: 5 }
const now = new Date('2026-12-04T18:00:00Z')

function logged(p: Prescription, sets: [number, number][], extra: Partial<LoggedExercise> = {}): LoggedExercise {
  return {
    exerciseId: p.exerciseId,
    prescription: p,
    skipped: false,
    pain: false,
    sets: sets.map(([w, r]) => ({ targetWeightKg: w, targetReps: p.repLow, weightKg: w, reps: r, done: true })),
    ...extra,
  }
}

function st(p: Prescription, s: Partial<ExerciseState>): ExerciseState {
  return { ...initialState(p), lastDoneAt: '2026-12-02T18:00:00Z', ...s }
}

describe('plan', () => {
  it('новичок: штанговые базовые — линейная 3×8, остальное двойная', () => {
    expect(buildPrescription('squat', prof)).toMatchObject({ type: 'linear', repLow: 8, repHigh: 8, sets: 3 })
    expect(buildPrescription('incline_db', prof)).toMatchObject({ type: 'double', repLow: 6, repHigh: 10 })
    expect(buildPrescription('curl', prof)).toMatchObject({ type: 'double', repLow: 10, repHigh: 15 })
  })
})

describe('шаблоны планов', () => {
  const base = { id: 'me' as const, name: '', sex: 'female' as const, age: 21, heightCm: 165, weightKg: 55, checkinHour: 21, createdAt: '', ...prof }

  it('упор на ягодицы, 3 дня → 2 дня ног/ягодиц + верх', () => {
    const rec = recommendPlans({ ...base, daysPerWeek: 3, focus: 'glutes' })[0]
    expect(rec.tpl.id).toBe('glute3')
    const days = buildDays('glute3', { ...base, focus: 'glutes', sessionMin: 60 })
    expect(days.map((d) => d.name)).toEqual(['Ноги и ягодицы', 'Верх тела', 'Ягодицы и задняя поверхность'])
    expect(days[0].exercises[0]).toMatchObject({ exerciseId: 'hip_thrust', sets: 4 })
    expect(days.every((d) => d.exercises.length <= 5)).toBe(true)
  })

  it('4 дня без упора → верх/низ; 6 → ТТН×2', () => {
    expect(recommendPlans({ ...base, daysPerWeek: 4, focus: 'balanced' })[0].tpl.id).toBe('ul4')
    expect(recommendPlans({ ...base, daysPerWeek: 6, focus: 'balanced' })[0].tpl.id).toBe('ppl6')
  })

  it('«нет в зале» и больные колени — упражнения заменяются', () => {
    const days = buildDays('fb3', { ...base, unavailable: ['squat'], limits: [] })
    expect(days[0].exercises[0].exerciseId).toBe('leg_press')
    const knee = buildDays('fb3', { ...base, limits: ['knee'] })
    const ids = knee.flatMap((d) => d.exercises.map((e) => e.exerciseId))
    expect(ids).not.toContain('squat')
    expect(ids).not.toContain('leg_press')
  })

  it('в одном дне нет повторов упражнений', () => {
    for (const t of ['fb3', 'ul4', 'ppl6', 'glute4', 'bro5']) {
      for (const d of buildDays(t, { ...base, sessionMin: 90 })) {
        const ids = d.exercises.map((e) => e.exerciseId)
        expect(new Set(ids).size).toBe(ids.length)
      }
    }
  })
})

describe('linear', () => {
  const squat = buildPrescription('squat', prof)
  const bench = buildPrescription('bench', prof)

  it('все подходы → +5 кг на присед, +2,5 на жим', () => {
    expect(evaluateExercise(logged(squat, [[60, 8], [60, 8], [60, 8]]), st(squat, { weightKg: 60 }), prof, { isDeload: false, now }).state.weightKg).toBe(65)
    expect(evaluateExercise(logged(bench, [[50, 8], [50, 8], [50, 8]]), st(bench, { weightKg: 50 }), prof, { isDeload: false, now }).state.weightKg).toBe(52.5)
  })

  it('прибавка не больше 10 % веса (но не меньше шага)', () => {
    expect(evaluateExercise(logged(squat, [[20, 8], [20, 8], [20, 8]]), st(squat, { weightKg: 20 }), prof, { isDeload: false, now }).state.weightKg).toBe(22.5)
  })

  it('неудача → тот же вес, третья подряд → −10 %', () => {
    const r1 = evaluateExercise(logged(bench, [[60, 8], [60, 7], [60, 6]]), st(bench, { weightKg: 60 }), prof, { isDeload: false, now })
    expect(r1.state).toMatchObject({ weightKg: 60, failStreak: 1 })
    const r3 = evaluateExercise(logged(bench, [[60, 8], [60, 7], [60, 6]]), st(bench, { weightKg: 60, failStreak: 2 }), prof, { isDeload: false, now })
    expect(r3.state).toMatchObject({ weightKg: 52.5, failStreak: 0, resetCount: 1 })
    expect(r3.suggestion.kind).toBe('down')
  })

  it('второй сброс → переход на двойную прогрессию', () => {
    const r = evaluateExercise(logged(bench, [[60, 5], [60, 5], [60, 5]]), st(bench, { weightKg: 60, failStreak: 2, resetCount: 1 }), prof, { isDeload: false, now })
    expect(r.state.type).toBe('double')
  })
})

describe('double', () => {
  const inc = buildPrescription('incline_db', prof) // 6–10, гантели шаг 2

  it('все подходы до верха → +шаг и снова с низа', () => {
    const r = evaluateExercise(logged(inc, [[20, 10], [20, 10], [20, 11]]), st(inc, { weightKg: 20, repTarget: 9 }), prof, { isDeload: false, now })
    expect(r.state).toMatchObject({ weightKg: 22, repTarget: 6 })
  })

  it('в диапазоне → цель повторов растёт', () => {
    const r = evaluateExercise(logged(inc, [[20, 8], [20, 7], [20, 7]]), st(inc, { weightKg: 20, repTarget: 6 }), prof, { isDeload: false, now })
    expect(r.state).toMatchObject({ weightKg: 20, repTarget: 8 })
    expect(r.suggestion.kind).toBe('reps')
  })

  it('два раза подряд ниже низа → −шаг', () => {
    const r = evaluateExercise(logged(inc, [[20, 5], [20, 4], [20, 4]]), st(inc, { weightKg: 20, failStreak: 1 }), prof, { isDeload: false, now })
    expect(r.state.weightKg).toBe(18)
  })
})

describe('особые случаи', () => {
  const bench = buildPrescription('bench', prof)

  it('пропуск — цель не меняется, на втором предлагаем замену', () => {
    const r = evaluateExercise(logged(bench, [], { skipped: true }), st(bench, { weightKg: 60, skipStreak: 1 }), prof, { isDeload: false, now })
    expect(r.state).toMatchObject({ weightKg: 60, skipStreak: 2 })
    expect(r.suggestion.reason).toMatch(/заменить/)
  })

  it('боль → −20 %, без прогрессии', () => {
    const r = evaluateExercise(logged(bench, [[60, 8], [60, 8], [60, 8]], { pain: true }), st(bench, { weightKg: 60 }), prof, { isDeload: false, now })
    expect(r.state.weightKg).toBe(47.5)
  })

  it('калибровка: первый раз запоминаем вес', () => {
    const r = evaluateExercise(logged(bench, [[40, 8], [40, 8], [40, 8]]), st(bench, { weightKg: null, lastDoneAt: null }), prof, { isDeload: false, now })
    expect(r.state.weightKg).toBe(40)
    expect(r.suggestion.kind).toBe('calibrated')
  })

  it('перерыв: <14 дней ×1, 3 недели ×0,9, 5 недель ×0,8', () => {
    expect(breakFactor('2026-11-25T18:00:00Z', now)).toBe(1)
    expect(breakFactor('2026-11-13T18:00:00Z', now)).toBe(0.9)
    expect(breakFactor('2026-10-30T18:00:00Z', now)).toBe(0.8)
    const t = targetsFor(st(bench, { weightKg: 60, lastDoneAt: '2026-11-13T18:00:00Z' }), bench, prof, false, now)
    expect(t.weightKg).toBe(55)
  })

  it('разгрузка: половина подходов, −10 % веса', () => {
    const t = targetsFor(st(bench, { weightKg: 60 }), bench, prof, true, now)
    expect(t).toMatchObject({ sets: 2, weightKg: 55 })
  })

  it('e1RM по Эпли, только ≤10 повторов', () => {
    expect(e1rm(100, 5)).toBe(116.7)
    expect(e1rm(100, 12)).toBeNull()
    expect(roundTo(57.4, 2.5)).toBe(57.5)
  })
})

describe('оценка тренировки', () => {
  const bench = buildPrescription('bench', prof)
  const base: Workout = { id: 'w', dayLabel: 'A', dayIdx: 0, startedAt: '2026-12-04T17:00:00Z', endedAt: '2026-12-04T18:00:00Z', isDeload: false, breakFactor: 1, exercises: [] }
  it('всё сделал + прогресс → хорошо; пропуск → норм', () => {
    const full = { ...base, exercises: [logged(bench, [[60, 8], [60, 8], [60, 8]])] }
    expect(rateWorkout(full, [{ exerciseId: 'bench', fromWeightKg: 60, toWeightKg: 62.5, toReps: 8, kind: 'up', reason: '' }], 0).rating).toBe('good')
    const skip = { ...base, exercises: [...full.exercises, ...Array.from({ length: 9 }, () => logged(bench, [[60, 8], [60, 8], [60, 8]])), logged(bench, [], { skipped: true })] }
    expect(rateWorkout(skip, [], 0).rating).toBe('ok')
  })
})

describe('питание', () => {
  it('масса 75 кг: белок ≥120 хорошо (при углеводах ≥300), ≥105 норм', () => {
    const t = nutritionTargets({ weightKg: 75, heightCm: 180, goal: 'mass' })
    expect(t).toMatchObject({ proteinGoodG: 120, proteinMinG: 105, carbsGoodG: 300 })
    expect(statusFromGrams(t, 130, 320)).toBe('good')
    expect(statusFromGrams(t, 130, 200)).toBe('ok')
    expect(statusFromGrams(t, 90)).toBe('bad')
  })
  it('ИМТ ≥ 30 → считаем от веса при ИМТ 25', () => {
    expect(nutritionTargets({ weightKg: 110, heightCm: 175, goal: 'fat_loss' }).refWeightKg).toBe(77)
  })
})
