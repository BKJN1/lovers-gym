import { EXERCISES, getExercise, usable } from '../exercises'
import type { ExerciseState, Focus, Goal, Prescription, Profile, Program, ProgramDay, ProgressionType, Role } from '../types'

/*
 * Шаблоны планов. Каждый день — список «слотов» (ролей) по приоритету.
 * 'role' — первое подходящее упражнение роли, 'role#1' — второе (для разнообразия),
 * 'role*4' — 4 подхода. Длина тренировки обрезает хвост списка.
 */
interface Tpl {
  id: string
  name: string
  short: string
  days: [label: string, name: string, slots: string[]][]
}

const FB_A = ['squat', 'hpush', 'hpull', 'vpush', 'ham_iso', 'biceps', 'lateral']
const FB_B = ['hinge', 'ipush', 'vpull', 'glute', 'lateral', 'triceps', 'calf']
const FB_C = ['squat#1', 'hpush', 'hpull#1', 'unilateral', 'rear', 'biceps#1', 'core']
const UP1 = ['hpush', 'hpull', 'vpush', 'vpull', 'triceps', 'biceps', 'lateral']
const UP2 = ['ipush', 'vpull#1', 'hpull#1', 'lateral', 'chest_iso', 'rear', 'biceps#1']
const LO1 = ['squat', 'hinge', 'quad_iso', 'ham_iso', 'calf', 'core']
const LO2 = ['glute', 'squat#1', 'unilateral', 'ham_iso#1', 'hinge#1', 'calf#1']
const PUSH = ['hpush', 'vpush', 'ipush', 'lateral', 'triceps', 'chest_iso']
const PULL = ['vpull', 'hpull', 'rear', 'biceps', 'hpull#1', 'biceps#1']
const LEGS = ['squat', 'hinge', 'quad_iso', 'ham_iso', 'calf', 'core']
const PUSH2 = ['ipush', 'vpush#1', 'hpush#1', 'lateral#1', 'triceps#1', 'chest_iso#1']
const PULL2 = ['vpull#1', 'hpull#1', 'rear#1', 'biceps#1', 'hpull#2']
const LEGS2 = ['glute', 'squat#1', 'unilateral', 'ham_iso#1', 'calf#1', 'core#1']
const G1 = ['glute*4', 'squat', 'hinge', 'glute_iso', 'ham_iso', 'calf']
const G2 = ['hinge*4', 'unilateral', 'glute#1', 'glute_iso#1', 'quad_iso', 'core']
const GUP = ['vpull', 'hpush', 'hpull', 'vpush', 'lateral', 'triceps', 'biceps']

export const TEMPLATES: Tpl[] = [
  { id: 'fb2', name: 'Всё тело ×2', short: '2 дня, каждая тренировка — всё тело', days: [['A', 'Всё тело A', FB_A], ['B', 'Всё тело B', FB_B]] },
  { id: 'fb3', name: 'Всё тело ×3', short: '3 дня, каждая тренировка — всё тело', days: [['A', 'Всё тело A', FB_A], ['B', 'Всё тело B', FB_B], ['C', 'Всё тело C', FB_C]] },
  { id: 'glute2', name: 'Ягодицы + всё тело', short: '2 дня: ноги/ягодицы и всё тело', days: [['A', 'Ноги и ягодицы', G1], ['B', 'Всё тело', ['hpush', 'vpull', 'unilateral', 'hpull', 'lateral', 'glute_iso']]] },
  { id: 'glute3', name: 'Ягодицы ×2 + верх', short: '3 дня: ноги/ягодицы, верх, ноги/ягодицы', days: [['A', 'Ноги и ягодицы', G1], ['B', 'Верх тела', GUP], ['C', 'Ягодицы и задняя поверхность', G2]] },
  { id: 'glute4', name: 'Ягодицы ×2 + верх ×2', short: '4 дня: низ/верх с упором на ягодицы', days: [['A', 'Ноги и ягодицы', G1], ['B', 'Верх тела', GUP], ['C', 'Ягодицы и задняя поверхность', G2], ['D', 'Верх тела 2', UP2]] },
  { id: 'ppl3', name: 'Тяни / Толкай / Ноги', short: '3 дня: жимы, тяги, ноги', days: [['A', 'Толкай (грудь, плечи, трицепс)', PUSH], ['B', 'Тяни (спина, бицепс)', PULL], ['C', 'Ноги', LEGS]] },
  { id: 'ul4', name: 'Верх / Низ', short: '4 дня: верх, низ, верх, низ', days: [['A', 'Верх 1', UP1], ['B', 'Низ 1', LO1], ['C', 'Верх 2', UP2], ['D', 'Низ 2', LO2]] },
  { id: 'pplul5', name: 'ТТН + Верх/Низ', short: '5 дней: толкай, тяни, ноги, верх, низ', days: [['A', 'Толкай', PUSH], ['B', 'Тяни', PULL], ['C', 'Ноги', LEGS], ['D', 'Верх', UP1], ['E', 'Низ', LO2]] },
  { id: 'ppl6', name: 'Тяни / Толкай / Ноги ×2', short: '6 дней: каждый день дважды в неделю', days: [['A', 'Толкай 1', PUSH], ['B', 'Тяни 1', PULL], ['C', 'Ноги 1', LEGS], ['D', 'Толкай 2', PUSH2], ['E', 'Тяни 2', PULL2], ['F', 'Ноги 2', LEGS2]] },
  { id: 'bro5', name: 'Классический сплит', short: '5 дней: одна группа мышц в день', days: [['A', 'Грудь', ['hpush', 'ipush', 'chest_iso', 'chest_iso#1', 'triceps']], ['B', 'Спина', ['vpull', 'hpull', 'hpull#1', 'vpull#1', 'rear']], ['C', 'Ноги', LEGS], ['D', 'Плечи', ['vpush', 'lateral', 'rear', 'lateral#1', 'core']], ['E', 'Руки', ['biceps', 'triceps', 'biceps#1', 'triceps#1', 'core#1']]] },
]

export interface PlanOption {
  tpl: Tpl
  recommended: boolean
  reason: string
}

const DAYS_WORD = (n: number) => `${n} ${n === 1 ? 'день' : n < 5 ? 'дня' : 'дней'}`

/** Рекомендация сплита по ответам анкеты + остальные варианты */
export function recommendPlans(p: Pick<Profile, 'experience' | 'goal'> & { daysPerWeek: number; focus: Focus }): PlanOption[] {
  const d = p.daysPerWeek
  let rec: string
  let why: string
  if (p.focus === 'glutes') {
    rec = d <= 2 ? 'glute2' : d === 3 ? 'glute3' : 'glute4'
    why = `Ты выбрал(а) упор на ягодицы: ноги/ягодицы ${d <= 2 ? 'раз' : 'два раза'} в неделю — мышца растёт лучше, когда её тренируют 2 раза в неделю, — плюс верх, чтобы не отставал.`
  } else if (d <= 2) {
    rec = 'fb2'
    why = 'При 2 тренировках каждую мышцу выгоднее нагружать в каждой — иначе она работает раз в неделю.'
  } else if (d === 3) {
    rec = 'fb3'
    why = p.experience === 'novice'
      ? 'Для старта 3 тренировки «всё тело» — лучший вариант: каждая мышца 3 раза в неделю, вес растёт быстро.'
      : 'Каждая мышца получает нагрузку 3 раза в неделю, объём распределён равномерно.'
  } else if (d === 4) {
    rec = 'ul4'
    why = '4 дня удобно делить на верх и низ: каждая мышца 2 раза в неделю, тренировки короче.'
  } else if (d === 5) {
    rec = 'pplul5'
    why = '5 дней: тяни/толкай/ноги + верх/низ — каждая мышца ~2 раза в неделю.'
  } else {
    rec = 'ppl6'
    why = '6 дней: тяни/толкай/ноги два круга — каждая мышца 2 раза в неделю.'
  }
  const reasonFor = (t: Tpl): string => {
    if (t.id === 'bro5') return 'Одна группа мышц в день — каждая мышца работает 1 раз в неделю. По исследованиям 2 раза эффективнее, но если так нравится — можно.'
    if (t.id === 'ppl3') return 'Каждая мышца 1 раз в неделю, зато тренировка сфокусирована. Хорош для тех, кто любит «день груди».'
    return t.short
  }
  const all = TEMPLATES.map((t) => ({ tpl: t, recommended: t.id === rec, reason: t.id === rec ? why : reasonFor(t) }))
  return all.sort((a, b) => Number(b.recommended) - Number(a.recommended) || Math.abs(a.tpl.days.length - d) - Math.abs(b.tpl.days.length - d))
}

export { DAYS_WORD }

interface RepScheme {
  linear: [number, number]
  compound: [number, number]
  isolation: [number, number]
  restCompound: number
}

const SCHEMES: Record<Goal, RepScheme> = {
  mass: { linear: [8, 8], compound: [6, 10], isolation: [10, 15], restCompound: 150 },
  strength: { linear: [5, 5], compound: [4, 6], isolation: [8, 12], restCompound: 180 },
  fat_loss: { linear: [8, 8], compound: [8, 12], isolation: [12, 15], restCompound: 120 },
  general: { linear: [8, 8], compound: [8, 12], isolation: [12, 15], restCompound: 120 },
}

export function buildPrescription(exerciseId: string, profile: Pick<Profile, 'goal' | 'experience'>, sets = 3): Prescription {
  const ex = getExercise(exerciseId)
  const s = SCHEMES[profile.goal]
  const linear = profile.experience === 'novice' && ex.equipment === 'barbell' && ex.compound && ex.role !== 'glute'
  const type: ProgressionType = linear ? 'linear' : 'double'
  const [repLow, repHigh] = linear ? s.linear : ex.compound ? s.compound : s.isolation
  return { exerciseId, sets, repLow, repHigh, type, restSec: ex.compound ? s.restCompound : 90 }
}

const MAX_EX: Record<number, number> = { 45: 4, 60: 5, 75: 6, 90: 7 }

function extraSet(role: Role, focus: Focus): number {
  if (focus === 'arms' && (role === 'biceps' || role === 'triceps')) return 1
  if (focus === 'upper' && ['hpush', 'ipush', 'vpull', 'hpull', 'vpush'].includes(role)) return 1
  if (focus === 'glutes' && (role === 'glute' || role === 'glute_iso')) return 1
  return 0
}

/** Собрать дни из шаблона под профиль: учитывает «нет в зале», ограничения и длину тренировки */
export function buildDays(tplId: string, profile: Profile): ProgramDay[] {
  const tpl = TEMPLATES.find((t) => t.id === tplId) ?? TEMPLATES[1]
  const unavailable = profile.unavailable ?? []
  const limits = profile.limits ?? []
  const focus = profile.focus ?? 'balanced'
  const max = MAX_EX[profile.sessionMin ?? 60] ?? 5
  return tpl.days.map(([label, name, slots]) => {
    const used = new Set<string>()
    const exercises: Prescription[] = []
    for (const slot of slots) {
      if (exercises.length >= max) break
      const m = /^([a-z_]+)(?:#(\d))?(?:\*(\d))?$/.exec(slot)
      if (!m) continue
      const role = m[1] as Role
      const variant = Number(m[2] ?? 0)
      const cands = EXERCISES.filter((e) => e.role === role && usable(e, unavailable, limits) && !used.has(e.id))
      if (!cands.length) continue
      const e = cands[Math.min(variant, cands.length - 1)]
      used.add(e.id)
      const baseSets = Number(m[3] ?? 3)
      exercises.push(buildPrescription(e.id, profile, Math.min(5, baseSets + (m[3] ? 0 : extraSet(role, focus)))))
    }
    return { label, name, exercises }
  })
}

export function newProgram(profile: Profile, days: ProgramDay[], tplId?: string, now = new Date()): Program {
  const tpl = TEMPLATES.find((t) => t.id === tplId)
  return {
    id: 'active',
    createdAt: now.toISOString(),
    goal: profile.goal,
    splitId: tplId ?? 'custom',
    splitName: tpl?.name ?? 'Свой план',
    days,
    nextDayIdx: 0,
    deloadEveryWeeks: 6,
    lastDeloadAt: now.toISOString(),
    deloadWorkoutsDone: 0,
  }
}

/** Совместимость со старым кодом/тестами */
export function generateProgram(profile: Profile, now = new Date()): Program {
  const rec = recommendPlans({ ...profile, daysPerWeek: profile.daysPerWeek ?? 3, focus: profile.focus ?? 'balanced' })[0]
  return newProgram(profile, buildDays(rec.tpl.id, profile), rec.tpl.id, now)
}

export function initialState(p: Prescription): ExerciseState {
  return {
    exerciseId: p.exerciseId,
    weightKg: null,
    repTarget: p.repLow,
    type: p.type,
    failStreak: 0,
    resetCount: 0,
    skipStreak: 0,
    painStreak: 0,
    lastDoneAt: null,
  }
}
