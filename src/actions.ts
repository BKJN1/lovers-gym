import { db, localDate, uid } from './db'
import { buildPrescription, initialState, newProgram } from './engine/plan'
import { e1rm, evaluateExercise, isDeloadDue, rateWorkout, RULES, targetsFor } from './engine/progression'
import { statusFromGrams, nutritionTargets } from './engine/nutrition'
import { alternatives, usable } from './exercises'
import type { CheckinStatus, ExerciseState, LoggedExercise, Profile, ProgramDay, Workout } from './types'

export async function saveProfile(profile: Profile) {
  await db.profile.put(profile)
}

/** Сохранить план (новый или отредактированный). История и рабочие веса не теряются. */
export async function savePlan(days: ProgramDay[], tplId?: string, keepProgress = false) {
  await db.transaction('rw', db.profile, db.program, db.states, async () => {
    const profile = await db.profile.get('me')
    if (!profile) return
    const old = await db.program.get('active')
    const program = newProgram(profile, days, tplId ?? old?.splitId)
    if (keepProgress && old) {
      program.createdAt = old.createdAt
      program.lastDeloadAt = old.lastDeloadAt
      program.deloadWorkoutsDone = old.deloadWorkoutsDone
      program.splitName = tplId ? program.splitName : old.splitName
      program.nextDayIdx = Math.min(old.nextDayIdx, days.length - 1)
    }
    await db.program.put(program)
    for (const d of days) {
      for (const p of d.exercises) {
        const existing = await db.states.get(p.exerciseId)
        if (!existing) await db.states.put(initialState(p))
        else if (existing.type !== p.type && existing.resetCount === 0) await db.states.put({ ...existing, type: p.type })
      }
    }
  })
}

/** «Нет в зале»: запомнить и подобрать замену в плане */
export async function markUnavailable(exerciseId: string): Promise<string | null> {
  const profile = await db.profile.get('me')
  const program = await db.program.get('active')
  if (!profile || !program) return null
  const unavailable = [...new Set([...(profile.unavailable ?? []), exerciseId])]
  await db.profile.put({ ...profile, unavailable })
  const alts = alternatives(exerciseId, unavailable, profile.limits ?? []).filter((a) => usable(a, unavailable, profile.limits ?? []))
  // замена подбирается в каждом дне отдельно: та же роль, но не то, что уже есть в этом дне
  let first: string | null = null
  const days = program.days.map((d) => {
    if (!d.exercises.some((e) => e.exerciseId === exerciseId)) return d
    const inDay = new Set(d.exercises.map((e) => e.exerciseId))
    const repl = alts.find((a) => !inDay.has(a.id))
    if (!repl) return { ...d, exercises: d.exercises.filter((e) => e.exerciseId !== exerciseId) }
    first ??= repl.id
    return { ...d, exercises: d.exercises.map((e) => (e.exerciseId === exerciseId ? buildPrescription(repl.id, profile, e.sets) : e)) }
  })
  await db.program.put({ ...program, days })
  for (const d of days) for (const e of d.exercises) if (!(await db.states.get(e.exerciseId))) await db.states.put(initialState(e))
  return first
}

export async function getActiveWorkout(): Promise<Workout | undefined> {
  const all = await db.workouts.toArray()
  return all.find((w) => !w.endedAt)
}

export async function startWorkout(now = new Date()): Promise<string> {
  // одна транзакция: двойной тап не создаст две тренировки
  return db.transaction('rw', [db.workouts, db.program, db.profile, db.states], () => startWorkoutTx(now))
}

async function startWorkoutTx(now: Date): Promise<string> {
  const active = await getActiveWorkout()
  if (active) return active.id
  const [program, profile] = await Promise.all([db.program.get('active'), db.profile.get('me')])
  if (!program || !profile) throw new Error('Нет плана')
  const dayIdx = program.nextDayIdx % program.days.length
  const day = program.days[dayIdx]
  const isDeload = isDeloadDue(program, now)
  let maxBreak = 1
  const exercises: LoggedExercise[] = []
  for (const p of day.exercises) {
    const state = (await db.states.get(p.exerciseId)) ?? initialState(p)
    const t = targetsFor(state, p, profile, isDeload, now)
    maxBreak = Math.min(maxBreak, t.breakFactor)
    exercises.push({
      exerciseId: p.exerciseId,
      prescription: p,
      skipped: false,
      pain: false,
      plannedSets: t.sets,
      sets: Array.from({ length: t.sets }, () => ({
        targetWeightKg: t.weightKg,
        targetReps: t.reps,
        weightKg: t.weightKg,
        reps: t.reps,
        done: false,
      })),
    })
  }
  const w: Workout = {
    id: uid(),
    dayLabel: day.label,
    dayName: day.name,
    dayIdx,
    startedAt: now.toISOString(),
    endedAt: null,
    isDeload,
    breakFactor: maxBreak,
    exercises,
  }
  await db.workouts.put(w)
  return w.id
}

export async function saveWorkout(w: Workout) {
  await db.workouts.put(w)
}

/** Изменить тренировку атомарно: читаем свежую версию из базы, чтобы быстрые тапы не затирали друг друга */
export async function updateWorkout(id: string, fn: (w: Workout) => void) {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id)
    if (!w) return
    fn(w)
    await db.workouts.put(w)
  })
}

export async function discardWorkout(id: string) {
  await db.workouts.delete(id)
}

function bestE1rm(ex: LoggedExercise): number | null {
  let best: number | null = null
  for (const s of ex.sets) {
    if (!s.done || !s.reps || !s.weightKg) continue
    const v = e1rm(s.weightKg, s.reps)
    if (v != null && (best == null || v > best)) best = v
  }
  return best
}

export async function finishWorkout(id: string, now = new Date()): Promise<Workout> {
  return db.transaction('rw', [db.workouts, db.states, db.program, db.profile], async () => {
    const w = await db.workouts.get(id)
    const profile = await db.profile.get('me')
    const program = await db.program.get('active')
    if (!w || !profile || !program) throw new Error('Тренировка не найдена')
    // уже завершена (двойной тап по «Готово») — второй раз прогрессию не считаем
    if (w.endedAt) return w
    const history = (await db.workouts.toArray()).filter((x) => x.endedAt && x.id !== id)

    const suggestions = []
    const prs: NonNullable<Workout['prs']> = []
    // если упражнение оказалось в тренировке дважды, оцениваем один раз — по записи, где сделано больше подходов
    const doneCount = (e: LoggedExercise) => (e.skipped ? -1 : e.sets.filter((x) => x.done).length)
    const byId = new Map<string, LoggedExercise>()
    for (const ex of w.exercises) {
      const prev = byId.get(ex.exerciseId)
      if (!prev || doneCount(ex) > doneCount(prev)) byId.set(ex.exerciseId, ex)
    }
    for (const ex of byId.values()) {
      const state: ExerciseState = (await db.states.get(ex.exerciseId)) ?? initialState(ex.prescription)
      const r = evaluateExercise(ex, state, profile, { isDeload: w.isDeload, now })
      await db.states.put(r.state)
      suggestions.push(r.suggestion)

      const best = bestE1rm(ex)
      if (best != null) {
        let prev: number | null = null
        for (const h of history) for (const hx of h.exercises) if (hx.exerciseId === ex.exerciseId) {
          const b = bestE1rm(hx)
          if (b != null && (prev == null || b > prev)) prev = b
        }
        if (prev != null && best > prev) prs.push({ exerciseId: ex.exerciseId, e1rm: best, prev })
      }
    }
    const done: Workout = { ...w, endedAt: now.toISOString(), suggestions, prs }
    const { rating, reason } = rateWorkout(done, suggestions, prs.length)
    done.rating = rating
    done.ratingReason = reason
    await db.workouts.put(done)

    const next = { ...program, nextDayIdx: (program.nextDayIdx + 1) % program.days.length }
    if (w.isDeload) {
      next.deloadWorkoutsDone += 1
      if (next.deloadWorkoutsDone >= Math.max(RULES.deloadWorkouts, program.days.length)) {
        next.deloadWorkoutsDone = 0
        next.lastDeloadAt = now.toISOString()
      }
    }
    await db.program.put(next)
    return done
  })
}

export async function replaceExercise(dayIdx: number, exIdx: number, newId: string) {
  const [program, profile] = await Promise.all([db.program.get('active'), db.profile.get('me')])
  if (!program || !profile) return
  const old = program.days[dayIdx]?.exercises[exIdx]
  const p = buildPrescription(newId, profile, old?.sets ?? 3)
  const days = program.days.map((d, i) =>
    i === dayIdx ? { ...d, exercises: d.exercises.map((e, j) => (j === exIdx ? p : e)) } : d,
  )
  await db.program.put({ ...program, days })
  if (!(await db.states.get(newId))) await db.states.put(initialState(p))
}

export async function saveCheckin(status: CheckinStatus | null, proteinG?: number, carbsG?: number, date = localDate()) {
  const profile = await db.profile.get('me')
  let final = status
  let source: 'self' | 'grams' = 'self'
  if (proteinG != null && profile) {
    final = statusFromGrams(nutritionTargets(profile), proteinG, carbsG)
    source = 'grams'
  }
  if (!final) return
  await db.checkins.put({ date, status: final, proteinG, carbsG, source })
}

export async function saveBodyWeight(weightKg: number, date = localDate()) {
  await db.body.put({ date, weightKg })
  const profile = await db.profile.get('me')
  if (profile) await db.profile.put({ ...profile, weightKg })
}
