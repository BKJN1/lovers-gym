import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, localDate } from '../db'
import { IconCheck } from '../icons'
import { getExercise } from '../exercises'
import { initialState } from '../engine/plan'
import { isDeloadDue, targetsFor } from '../engine/progression'
import { startWorkout } from '../actions'
import { Card, fmtKg, RATING } from '../ui'
import { NutritionQuick } from './Nutrition'

export function Today({ onStart }: { onStart: (id: string) => void }) {
  const [starting, setStarting] = useState(false)
  const data = useLiveQuery(async () => {
    const [profile, program, states, workouts] = await Promise.all([db.profile.get('me'), db.program.get('active'), db.states.toArray(), db.workouts.toArray()])
    return { profile, program, states, workouts: workouts.filter((w) => w.endedAt) }
  })
  if (!data?.profile || !data.program) return null
  const { profile, program, states, workouts } = data
  const now = new Date()
  const dayIdx = program.nextDayIdx % program.days.length
  const day = program.days[dayIdx]
  const deload = isDeloadDue(program, now)
  const stateMap = new Map(states.map((s) => [s.exerciseId, s]))
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString()
  const thisWeek = workouts.filter((w) => w.startedAt >= weekAgo)
  const last = [...workouts].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
  let breakNote = false

  const rows = day.exercises.map((p) => {
    const s = stateMap.get(p.exerciseId) ?? initialState(p)
    const t = targetsFor(s, p, profile, deload, now)
    if (t.breakFactor < 1) breakNote = true
    return { p, t, name: getExercise(p.exerciseId).name }
  })

  // неделя с понедельника: в какие дни были тренировки
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  const doneDays = new Set(workouts.map((w) => localDate(new Date(w.startedAt))))
  const week = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((label, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    const key = localDate(d)
    return { label, done: doneDays.has(key), today: key === localDate(now) }
  })
  const minutes = profile.sessionMin ?? 60
  // «Толкай (грудь, плечи, трицепс)» → заголовок «Толкай» и подпись «грудь, плечи, трицепс»
  const fullName = day.name ?? `День ${day.label}`
  const m = fullName.match(/^(.+?)\s*\((.+)\)\s*$/)
  const title = m ? m[1] : fullName
  const sub = m ? m[2] : null
  const shown = rows.slice(0, 4)

  return (
    <div className="screen">
      <header>
        <div className="hello-date">{now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())}</div>
        <h1>{profile.name ? `Привет, ${profile.name}` : 'Привет'}</h1>
      </header>

      <div className="week" aria-label={`На этой неделе тренировок: ${thisWeek.length} из ${program.days.length}`}>
        {week.map((d) => (
          <div key={d.label} className={`${d.done ? 'done' : ''} ${d.today ? 'today' : ''}`}>
            <i>{d.done && <IconCheck size={16} />}</i>
            {d.label}
          </div>
        ))}
      </div>

      <Card className="next">
        <div className="next-head">
          <div className="next-meta">Сегодня · ~{minutes} мин</div>
          {deload && <span className="badge">Разгрузка</span>}
        </div>
        <h1>{title}</h1>
        {sub && <div className="next-sub">{sub}</div>}
        {deload && <p className="muted small">Неделя разгрузки: меньше подходов и −10 % веса, чтобы восстановиться.</p>}
        {breakNote && <p className="muted small">Был перерыв — веса снижены, чтобы спокойно вернуться.</p>}
        <div className="ex-chips">
          {shown.map(({ p, t, name }) => (
            <span key={p.exerciseId}>
              {name}
              {t.weightKg != null && <b> · {fmtKg(t.weightKg)}</b>}
            </span>
          ))}
          {rows.length > shown.length && <span className="muted">+{rows.length - shown.length}</span>}
        </div>
        <button
          className="primary big"
          disabled={starting}
          onClick={async () => {
            setStarting(true)
            try {
              onStart(await startWorkout())
            } finally {
              setStarting(false)
            }
          }}
        >
          Начать тренировку
        </button>
      </Card>

      <NutritionQuick />

      {last?.rating && (
        <Card>
          <div className="muted small">Прошлая тренировка · {new Date(last.startedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</div>
          <div className={`rating-line ${RATING[last.rating].cls}`}>
            {RATING[last.rating].icon} {RATING[last.rating].label}
          </div>
          {last.ratingReason && <div className="muted small">{last.ratingReason}</div>}
        </Card>
      )}
    </div>
  )
}
