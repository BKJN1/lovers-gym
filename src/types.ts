export type Goal = 'mass' | 'fat_loss' | 'strength' | 'general'
export type Experience = 'novice' | 'intermediate'
export type Sex = 'male' | 'female'
export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight'
export type ProgressionType = 'linear' | 'double'
export type Rating = 'good' | 'ok' | 'bad'
export type CheckinStatus = 'good' | 'ok' | 'bad'

export interface Profile {
  id: 'me'
  name: string
  sex: Sex
  age: number
  heightCm: number
  weightKg: number
  goal: Goal
  experience: Experience
  /** минимальный шаг штанги, кг (2 блина по 1,25 = 2,5) */
  barbellStepKg: number
  /** шаг гантелей в зале, кг */
  dumbbellStepKg: number
  /** шаг тренажёров/блоков, кг */
  machineStepKg: number
  checkinHour: number
  createdAt: string
  /** ответы «обсуждения» плана */
  daysPerWeek?: number
  sessionMin?: number
  focus?: Focus
  limits?: Limit[]
  /** упражнения, которых нет в зале (отмечено на тренировке) */
  unavailable?: string[]
  /** оформление: цветовая тема, «как в телефоне», форма глаголов (сделал/сделала) */
  theme?: ThemeId
  themeAuto?: boolean
  voice?: 'm' | 'f'
}

export type ThemeId = 'graphite' | 'night' | 'steel' | 'warm'

export type Focus = 'balanced' | 'glutes' | 'upper' | 'arms'
export type Limit = 'knee' | 'back' | 'shoulder'
export type MuscleGroup = 'legs' | 'glutes' | 'chest' | 'back' | 'shoulders' | 'arms' | 'core'
export type Role =
  | 'squat' | 'unilateral' | 'quad_iso' | 'hinge' | 'ham_iso' | 'glute' | 'glute_iso' | 'calf'
  | 'hpush' | 'ipush' | 'vpush' | 'chest_iso' | 'hpull' | 'vpull' | 'lateral' | 'rear'
  | 'biceps' | 'triceps' | 'core'

export interface Exercise {
  id: string
  name: string
  group: MuscleGroup
  role: Role
  equipment: Equipment
  /** папка с картинками в public/ex */
  img: string
  stress: Limit[]
  /** нижняя часть тела — шаг прогрессии больше */
  lower: boolean
  compound: boolean
  cues: string[]
  mistakes: string[]
}

export interface Prescription {
  exerciseId: string
  sets: number
  repLow: number
  repHigh: number
  type: ProgressionType
  restSec: number
}

export interface ProgramDay {
  label: string
  /** «Ноги и ягодицы», «Верх» … */
  name?: string
  exercises: Prescription[]
}

export interface Program {
  id: 'active'
  createdAt: string
  goal: Goal
  splitId?: string
  splitName?: string
  days: ProgramDay[]
  /** индекс следующего дня A/B/C — пропущенная тренировка не перескакивается */
  nextDayIdx: number
  deloadEveryWeeks: number
  /** когда последний раз была разгрузка (или старт программы) */
  lastDeloadAt: string
  /** сколько тренировок текущей разгрузочной недели уже сделано (неделя = один круг дней) */
  deloadWorkoutsDone: number
}

export interface ExerciseState {
  exerciseId: string
  /** null — ещё не калибровали (первая тренировка: вес выбирает человек) */
  weightKg: number | null
  repTarget: number
  /** может отличаться от плана: после 2 сбросов линейная → двойная */
  type: ProgressionType
  failStreak: number
  resetCount: number
  skipStreak: number
  painStreak: number
  lastDoneAt: string | null
}

export interface LoggedSet {
  targetWeightKg: number | null
  targetReps: number
  weightKg: number | null
  reps: number | null
  done: boolean
  doneAt?: string
}

export interface LoggedExercise {
  exerciseId: string
  prescription: Prescription
  skipped: boolean
  pain: boolean
  sets: LoggedSet[]
  /** сколько подходов было по плану (удалённый подход всё равно считается невыполненным) */
  plannedSets?: number
}

export interface Suggestion {
  exerciseId: string
  fromWeightKg: number | null
  toWeightKg: number | null
  toReps: number
  kind: 'up' | 'reps' | 'same' | 'down' | 'calibrated' | 'skip'
  reason: string
}

export interface Workout {
  id: string
  dayLabel: string
  dayName?: string
  dayIdx: number
  startedAt: string
  endedAt: string | null
  isDeload: boolean
  breakFactor: number
  exercises: LoggedExercise[]
  rating?: Rating
  ratingReason?: string
  suggestions?: Suggestion[]
  prs?: { exerciseId: string; e1rm: number; prev: number | null }[]
  note?: string
}

export interface Checkin {
  date: string // YYYY-MM-DD
  status: CheckinStatus
  proteinG?: number
  carbsG?: number
  note?: string
  source: 'self' | 'grams'
}

export interface BodyMetric {
  date: string
  weightKg: number
}
