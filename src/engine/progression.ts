import { getExercise } from '../exercises'
import type { ExerciseState, LoggedExercise, Prescription, Profile, Program, Rating, Suggestion, Workout } from '../types'

/*
 * Движок прогрессии. Чистые функции, без базы — их легко тестировать.
 * Источники правил (см. отчёт):
 *  - линейная: +2,5 кг верх / +5 кг низ (GZCLP), 3 неудачи подряд → −10 % (StrongLifts);
 *  - двойная: держим вес, пока все подходы не дойдут до верха диапазона, потом +шаг;
 *  - разгрузка раз в 4–8 недель (Bell 2023); перерыв до ~3 недель почти без потерь.
 * Пороги перерывов, боли, пропусков — гипотезы, вынесены в константы.
 */
export const RULES = {
  linearFailsBeforeReset: 3,
  resetFactor: 0.9,
  resetsBeforeSwitchToDouble: 2,
  doubleFailsBeforeDrop: 2,
  painFactor: 0.8,
  maxIncreaseShare: 0.1,
  deloadWeightFactor: 0.9,
  deloadWorkouts: 3,
}

type StepProfile = Pick<Profile, 'barbellStepKg' | 'dumbbellStepKg' | 'machineStepKg'>

/** Шаг округления весов для оборудования */
export function roundStep(exerciseId: string, p: StepProfile): number {
  const ex = getExercise(exerciseId)
  if (ex.equipment === 'barbell') return p.barbellStepKg
  if (ex.equipment === 'dumbbell') return p.dumbbellStepKg
  if (ex.equipment === 'bodyweight') return 0
  return p.machineStepKg
}

/** Шаг прибавки: на штанге для ног/тяги — двойной (+5 кг) */
export function increment(exerciseId: string, p: StepProfile): number {
  const ex = getExercise(exerciseId)
  const step = roundStep(exerciseId, p)
  return ex.equipment === 'barbell' && ex.lower ? step * 2 : step
}

export function roundTo(w: number, step: number, mode: 'nearest' | 'down' = 'nearest'): number {
  if (!step) return Math.round(w * 100) / 100
  const k = w / step
  const n = mode === 'down' ? Math.floor(k + 1e-9) : Math.round(k)
  return Math.round(n * step * 100) / 100
}

/** Коэффициент после перерыва в упражнении (гипотеза; доказано только «~3 недели почти без потерь») */
export function breakFactor(lastDoneAt: string | null, now: Date): number {
  if (!lastDoneAt) return 1
  const days = (now.getTime() - new Date(lastDoneAt).getTime()) / 86_400_000
  if (days < 14) return 1
  if (days < 28) return 0.9
  if (days < 56) return 0.8
  return 0.7
}

export function repRange(state: ExerciseState, p: Prescription): [number, number] {
  if (state.type === 'double' && p.repLow === p.repHigh) return [p.repLow, p.repLow + 4]
  return [p.repLow, p.repHigh]
}

export interface Targets {
  sets: number
  weightKg: number | null
  reps: number
  breakFactor: number
}

export function targetsFor(state: ExerciseState, p: Prescription, prof: StepProfile, isDeload: boolean, now: Date): Targets {
  const bf = breakFactor(state.lastDoneAt, now)
  const step = roundStep(p.exerciseId, prof)
  let weight = state.weightKg
  if (weight != null) weight = roundTo(weight * bf * (isDeload ? RULES.deloadWeightFactor : 1), step)
  const [lo] = repRange(state, p)
  const reps = state.type === 'linear' ? lo : Math.max(lo, state.repTarget)
  return { sets: isDeload ? Math.ceil(p.sets / 2) : p.sets, weightKg: weight, reps, breakFactor: bf }
}

export function isDeloadDue(program: Program, now: Date): boolean {
  if (program.deloadWorkoutsDone > 0) return true
  const weeks = (now.getTime() - new Date(program.lastDeloadAt).getTime()) / (7 * 86_400_000)
  return weeks >= program.deloadEveryWeeks
}

export function e1rm(weightKg: number, reps: number): number | null {
  if (!weightKg || reps < 1 || reps > 10) return null
  if (reps === 1) return weightKg
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10
}

const fmt = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/**
 * Разбор одного упражнения после тренировки → новое состояние + подсказка с причиной.
 */
export function evaluateExercise(
  logged: LoggedExercise,
  state: ExerciseState,
  prof: StepProfile,
  ctx: { isDeload: boolean; now: Date },
): { state: ExerciseState; suggestion: Suggestion } {
  const p = logged.prescription
  const s: ExerciseState = { ...state }
  const working = logged.sets.filter((x) => x.done && x.reps != null && x.reps > 0)
  const step = roundStep(p.exerciseId, prof)
  const [lo, hi] = repRange(state, p)
  const base0 = state.weightKg

  const mk = (kind: Suggestion['kind'], reason: string): { state: ExerciseState; suggestion: Suggestion } => ({
    state: s,
    suggestion: {
      exerciseId: p.exerciseId,
      fromWeightKg: base0,
      toWeightKg: s.weightKg,
      toReps: s.type === 'linear' ? lo : s.repTarget,
      kind,
      reason,
    },
  })

  // Пропуск — не неудача: цель остаётся прежней
  if (logged.skipped || working.length === 0) {
    s.skipStreak += 1
    return mk(
      'skip',
      s.skipStreak >= 2
        ? `Пропущено ${s.skipStreak} раза подряд — может, заменить упражнение? Цель та же.`
        : 'Пропущено — в следующий раз та же цель.',
    )
  }
  s.skipStreak = 0
  s.lastDoneAt = ctx.now.toISOString()

  const weights = working.map((x) => x.weightKg ?? 0)
  const minW = Math.min(...weights)
  const maxW = Math.max(...weights)
  const minReps = Math.min(...working.map((x) => x.reps!))

  // Боль — без прогрессии, снижаем от рабочего веса (а не от облегчённого веса разгрузки)
  if (logged.pain) {
    s.painStreak += 1
    const ref = state.weightKg != null ? Math.max(maxW, roundTo(state.weightKg * breakFactor(state.lastDoneAt, ctx.now), step)) : maxW
    s.weightKg = roundTo(ref * RULES.painFactor, step, 'down')
    s.failStreak = 0
    const extra = s.painStreak >= 2 ? ' Боль второй раз подряд — лучше показаться врачу или физиотерапевту.' : ''
    return mk('down', `Отмечена боль — вес снижен на 20 % (до ${fmt(s.weightKg)} кг).${extra}`)
  }
  s.painStreak = 0

  // Калибровка: первая тренировка, вес выбирал человек
  if (state.weightKg == null) {
    // вес не ввели (а упражнение не с собственным весом) — не запоминаем «0 кг», подберём в следующий раз
    if (step > 0 && maxW <= 0) {
      s.weightKg = null
      return mk('calibrated', 'Вес не указан — в следующий раз снова подбери рабочий вес и впиши его.')
    }
    s.weightKg = roundTo(maxW, step)
    s.repTarget = lo
    if (s.type === 'double' && minReps >= hi) {
      s.weightKg = roundTo(maxW + step, step)
      return mk('up', `Первая тренировка: ${fmt(maxW)} кг оказалось легко (все подходы ≥ ${hi}) → ${fmt(s.weightKg)} кг.`)
    }
    if (s.type === 'double') s.repTarget = Math.min(hi, Math.max(lo, minReps + 1))
    return mk('calibrated', `Первая тренировка: запомнил рабочий вес ${fmt(s.weightKg)} кг.`)
  }

  if (ctx.isDeload) {
    // после перерыва рабочий вес всё равно снижаем — иначе после разгрузки сразу вернётся старый вес
    const bfD = breakFactor(state.lastDoneAt, ctx.now)
    if (bfD < 1) {
      s.weightKg = roundTo(state.weightKg * bfD, step)
      return mk('down', `Разгрузка после перерыва — рабочий вес теперь ${fmt(s.weightKg)} кг, дальше прибавляем постепенно.`)
    }
    return mk('same', 'Разгрузка — прогрессии нет, вес остаётся прежним.')
  }

  // После перерыва база = сниженный вес
  const bf = breakFactor(state.lastDoneAt, ctx.now)
  let base = bf < 1 ? roundTo(state.weightKg * bf, step) : state.weightKg
  // Человек сам взял больше — принимаем это как новую базу
  if (minW > base) base = minW
  s.weightKg = base

  const allSets = working.length >= (logged.plannedSets ?? p.sets)
  const usedTarget = minW >= base

  if (s.type === 'linear') {
    const success = allSets && usedTarget && working.every((x) => x.reps! >= lo)
    if (success) {
      const inc = Math.min(increment(p.exerciseId, prof), Math.max(step, base * RULES.maxIncreaseShare))
      s.weightKg = roundTo(base + inc, step)
      s.failStreak = 0
      return mk('up', `Все подходы по ${lo} выполнены → +${fmt(s.weightKg - base)} кг.`)
    }
    s.failStreak += 1
    if (s.failStreak >= RULES.linearFailsBeforeReset) {
      s.weightKg = roundTo(base * RULES.resetFactor, step, 'down')
      s.failStreak = 0
      s.resetCount += 1
      if (s.resetCount >= RULES.resetsBeforeSwitchToDouble) {
        s.type = 'double'
        s.repTarget = p.repLow
        return mk('down', `Третья неудача подряд, уже второй сброс → −10 % (${fmt(s.weightKg)} кг) и переход на двойную прогрессию ${p.repLow}–${p.repLow + 4}.`)
      }
      return mk('down', `Третья неудача подряд → вес −10 % (${fmt(s.weightKg)} кг), разгоняемся снова.`)
    }
    return mk('same', `Не все повторы (${s.failStreak}/${RULES.linearFailsBeforeReset} неудач подряд) — тот же вес.`)
  }

  // Двойная прогрессия
  if (allSets && usedTarget && minReps >= hi && step === 0) {
    s.repTarget = hi
    s.failStreak = 0
    return mk('same', `Все подходы до ${hi} повторов со своим весом — пора добавить отягощение (впиши доп. вес).`)
  }
  if (allSets && usedTarget && minReps >= hi) {
    s.weightKg = roundTo(base + step, step)
    s.repTarget = lo
    s.failStreak = 0
    return mk('up', `Все подходы до ${hi} повторов → +${fmt(step)} кг, снова с ${lo} повторов.`)
  }
  if (minReps < lo) {
    s.failStreak += 1
    if (s.failStreak >= RULES.doubleFailsBeforeDrop) {
      s.weightKg = Math.max(step, roundTo(base - step, step))
      s.failStreak = 0
      s.repTarget = lo
      return mk('down', `Два раза подряд меньше ${lo} повторов → −${fmt(step)} кг.`)
    }
    return mk('same', `Меньше ${lo} повторов — пробуем этот вес ещё раз.`)
  }
  s.failStreak = 0
  const prev = Math.max(lo, state.repTarget)
  s.repTarget = Math.min(hi, Math.max(prev, minReps + 1))
  if (!allSets) return mk('same', 'Не все подходы сделаны — та же цель.')
  return s.repTarget > prev
    ? mk('reps', `Цель на следующий раз: ${s.repTarget} повторов во всех подходах с ${fmt(base)} кг.`)
    : mk('same', `Добиваем ${s.repTarget} повторов во всех подходах.`)
}

export interface WorkoutStats {
  durationMin: number
  setsDone: number
  tonnageKg: number
  completion: number
  skipped: number
}

export function workoutStats(w: Workout): WorkoutStats {
  let target = 0
  let got = 0
  let setsDone = 0
  let tonnage = 0
  let skipped = 0
  for (const ex of w.exercises) {
    const done = ex.sets.filter((x) => x.done && x.reps)
    if (ex.skipped || done.length === 0) skipped += 1
    const missing = Math.max(0, (ex.plannedSets ?? 0) - ex.sets.length)
    target += missing * (ex.sets[0]?.targetReps ?? ex.prescription.repLow)
    for (const set of ex.sets) {
      target += set.targetReps
      if (set.done && set.reps) {
        got += Math.min(set.reps, set.targetReps)
        setsDone += 1
        tonnage += (set.weightKg ?? 0) * set.reps
      }
    }
  }
  const end = w.endedAt ? new Date(w.endedAt) : new Date()
  return {
    durationMin: Math.round((end.getTime() - new Date(w.startedAt).getTime()) / 60000),
    setsDone,
    tonnageKg: Math.round(tonnage),
    completion: target ? got / target : 0,
    skipped,
  }
}

/** Оценка тренировки (пороги — гипотеза, см. отчёт) */
export function rateWorkout(w: Workout, suggestions: Suggestion[], prCount: number): { rating: Rating; reason: string } {
  const st = workoutStats(w)
  const pct = Math.round(st.completion * 100)
  const progressed = prCount > 0 || suggestions.some((x) => x.kind === 'up' || x.kind === 'reps')
  if (st.completion >= 0.95 && st.skipped === 0 && (progressed || w.isDeload)) {
    return { rating: 'good', reason: `Выполнено ${pct} % плана, без пропусков${w.isDeload ? '' : ', есть прогресс'}.` }
  }
  if (st.completion >= 0.8 && st.skipped <= 1) {
    const why = st.skipped ? 'пропущено одно упражнение' : !progressed && st.completion >= 0.95 ? 'план выполнен, но без прироста' : 'не все повторы'
    return { rating: 'ok', reason: `Выполнено ${pct} % плана — ${why}.` }
  }
  return { rating: 'bad', reason: `Выполнено ${pct} % плана${st.skipped ? `, пропущено упражнений: ${st.skipped}` : ''}.` }
}
