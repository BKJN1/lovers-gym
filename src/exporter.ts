import { db, localDate } from './db'
import { getExercise } from './exercises'
import { e1rm, workoutStats } from './engine/progression'
import { GOAL_LABEL, nutritionTargets } from './engine/nutrition'
import type { Workout } from './types'

export type Period = 'day' | 'week' | 'month' | 'all'

export function periodStart(period: Period, now = new Date()): Date {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  if (period === 'week') d.setDate(d.getDate() - 6)
  if (period === 'month') d.setDate(d.getDate() - 29)
  if (period === 'all') return new Date(0)
  return d
}

const STATUS_RU = { good: 'хорошо', ok: 'норм', bad: 'плохо' } as const

async function finishedIn(period: Period): Promise<Workout[]> {
  const from = periodStart(period).toISOString()
  return (await db.workouts.toArray())
    .filter((w) => w.endedAt && w.startedAt >= from)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Плоский CSV: одна строка = один подход. Удобно для таблиц и ИИ. */
export async function exportCSV(period: Period): Promise<string> {
  const rows = [['date', 'workout_id', 'day', 'deload', 'exercise', 'set', 'target_kg', 'target_reps', 'weight_kg', 'reps', 'done', 'skipped', 'pain']]
  for (const w of await finishedIn(period)) {
    const date = localDate(new Date(w.startedAt))
    for (const ex of w.exercises) {
      const name = getExercise(ex.exerciseId).name
      if (ex.skipped) {
        rows.push([date, w.id, w.dayLabel, String(w.isDeload), name, '', '', '', '', '', 'false', 'true', String(ex.pain)])
        continue
      }
      ex.sets.forEach((s, i) =>
        rows.push([date, w.id, w.dayLabel, String(w.isDeload), name, String(i + 1), String(s.targetWeightKg ?? ''), String(s.targetReps), String(s.weightKg ?? ''), String(s.reps ?? ''), String(s.done), 'false', String(ex.pain)]),
      )
    }
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n')
}

/** Текст «для ИИ»: сводка + сырые данные. Вставляешь в Claude/ChatGPT и спрашиваешь. */
export async function aiSummary(period: Period): Promise<string> {
  const profile = await db.profile.get('me')
  const workouts = await finishedIn(period)
  const from = localDate(periodStart(period))
  const checkins = (await db.checkins.toArray()).filter((c) => c.date >= from).sort((a, b) => a.date.localeCompare(b.date))
  const body = (await db.body.toArray()).filter((b) => b.date >= from).sort((a, b) => a.date.localeCompare(b.date))
  const label = { day: 'сегодня', week: 'последние 7 дней', month: 'последние 30 дней', all: 'всё время' }[period]

  const out: string[] = []
  out.push(`# Мои тренировки и питание — ${label}`)
  if (profile) {
    const t = nutritionTargets(profile)
    out.push(
      `Профиль: ${profile.sex === 'male' ? 'М' : 'Ж'}, ${profile.age} лет, ${profile.heightCm} см, ${profile.weightKg} кг. Цель: ${GOAL_LABEL[profile.goal]}. Опыт: ${profile.experience === 'novice' ? 'новичок' : 'средний'}. План: full-body A/B/C 3 раза в неделю.`,
      `Нормы: белок «хорошо» ≥${t.proteinGoodG} г, минимум ${t.proteinMinG} г${t.carbsGoodG ? `, углеводы ≥${t.carbsGoodG} г` : ''}.`,
    )
  }
  out.push('', `## Тренировки (${workouts.length})`)
  const perEx = new Map<string, { first: number | null; last: number | null; best: number | null }>()
  for (const w of workouts) {
    const st = workoutStats(w)
    out.push(`- ${localDate(new Date(w.startedAt))} день ${w.dayLabel}${w.isDeload ? ' (разгрузка)' : ''}: оценка ${w.rating ? STATUS_RU[w.rating] : '—'}, выполнено ${Math.round(st.completion * 100)} %, подходов ${st.setsDone}, тоннаж ${st.tonnageKg} кг, ${st.durationMin} мин`)
    for (const ex of w.exercises) {
      const name = getExercise(ex.exerciseId).name
      if (ex.skipped) {
        out.push(`  - ${name}: ПРОПУЩЕНО`)
        continue
      }
      const sets = ex.sets.filter((s) => s.done).map((s) => `${s.weightKg ?? 0}×${s.reps}`).join(', ')
      const tgt = !ex.sets[0] ? '' : ex.sets[0].targetWeightKg == null ? `подбор веса, ${ex.sets[0].targetReps} повт.` : `${ex.sets[0].targetWeightKg}×${ex.sets[0].targetReps}`
      out.push(`  - ${name}: ${sets || 'нет подходов'} (цель ${tgt})${ex.pain ? ' БОЛЬ' : ''}`)
      let best: number | null = null
      for (const s of ex.sets) if (s.done && s.weightKg && s.reps) {
        const v = e1rm(s.weightKg, s.reps)
        if (v != null && (best == null || v > best)) best = v
      }
      const cur = perEx.get(name) ?? { first: null, last: null, best: null }
      if (best != null) {
        if (cur.first == null) cur.first = best
        cur.last = best
        cur.best = Math.max(cur.best ?? 0, best)
      }
      perEx.set(name, cur)
    }
  }
  if (perEx.size) {
    out.push('', '## Динамика e1RM (оценка максимума, формула Эпли)')
    for (const [name, v] of perEx) if (v.first != null) out.push(`- ${name}: ${v.first} → ${v.last} кг (лучший ${v.best})`)
  }
  out.push('', `## Питание (${checkins.length} отметок)`)
  for (const c of checkins) out.push(`- ${c.date}: ${STATUS_RU[c.status]}${c.proteinG != null ? `, белок ${c.proteinG} г` : ''}${c.carbsG != null ? `, углеводы ${c.carbsG} г` : ''}`)
  if (body.length) {
    out.push('', '## Вес тела')
    for (const b of body) out.push(`- ${b.date}: ${b.weightKg} кг`)
  }
  out.push('', 'Проанализируй прогресс, что мешает, и что поменять в плане и питании на следующую неделю.')
  return out.join('\n')
}

/** Отдать файл: системное меню «Поделиться» (iPhone), иначе скачивание. */
export async function shareFile(name: string, text: string, mime: string) {
  const file = new File([text], name, { type: mime })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/**
 * Скопировать текст, который ещё готовится. Вызывать сразу из нажатия, без await перед этим:
 * Safari на iPhone разрешает копировать только «внутри» нажатия, поэтому передаём ему обещание текста.
 */
export async function copyText(text: string | Promise<string>): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const blob = Promise.resolve(text).then((t) => new Blob([t], { type: 'text/plain' }))
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
      return true
    }
  } catch {
    /* ниже — запасной способ */
  }
  try {
    await navigator.clipboard.writeText(await text)
    return true
  } catch {
    return false
  }
}
