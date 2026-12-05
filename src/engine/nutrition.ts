import type { CheckinStatus, Goal, Profile } from '../types'

/*
 * Нормы на день (г/кг массы тела):
 *  белок 1,6 г/кг — выше прирост мышц не растёт (Morton 2018); ISSN: 1,4–2,0, в дефиците выше.
 *  углеводы 3–7 г/кг — доказано слабо, поэтому учитываем только на массе/силе.
 * Пороги «хорошо/норм/плохо» — гипотеза (см. отчёт). При ИМТ ≥ 30 считаем от веса при ИМТ 25.
 */
const NORMS: Record<Goal, { proteinGood: number; proteinMin: number; carbsGood: number | null }> = {
  mass: { proteinGood: 1.6, proteinMin: 1.4, carbsGood: 4 },
  strength: { proteinGood: 1.6, proteinMin: 1.4, carbsGood: 3 },
  fat_loss: { proteinGood: 2.0, proteinMin: 1.6, carbsGood: null },
  general: { proteinGood: 1.6, proteinMin: 1.2, carbsGood: null },
}

export interface NutritionTargets {
  refWeightKg: number
  proteinGoodG: number
  proteinMinG: number
  carbsGoodG: number | null
}

export function referenceWeight(p: Pick<Profile, 'weightKg' | 'heightCm'>): number {
  const h = p.heightCm / 100
  const bmi = p.weightKg / (h * h)
  return bmi >= 30 ? Math.round(25 * h * h) : p.weightKg
}

export function nutritionTargets(p: Pick<Profile, 'weightKg' | 'heightCm' | 'goal'>): NutritionTargets {
  const n = NORMS[p.goal]
  const w = referenceWeight(p)
  const r5 = (x: number) => Math.round(x / 5) * 5
  return {
    refWeightKg: w,
    proteinGoodG: r5(w * n.proteinGood),
    proteinMinG: r5(w * n.proteinMin),
    carbsGoodG: n.carbsGood ? r5(w * n.carbsGood) : null,
  }
}

/** Статус по введённым граммам. Углеводы не введены — оцениваем только по белку. */
export function statusFromGrams(t: NutritionTargets, proteinG: number, carbsG?: number): CheckinStatus {
  const carbsOk = t.carbsGoodG == null || carbsG == null || carbsG >= t.carbsGoodG
  if (proteinG >= t.proteinGoodG && carbsOk) return 'good'
  if (proteinG >= t.proteinMinG) return 'ok'
  return 'bad'
}

export const GOAL_LABEL: Record<Goal, string> = {
  mass: 'Набор массы',
  fat_loss: 'Сброс жира',
  strength: 'Сила',
  general: 'Общая форма',
}
