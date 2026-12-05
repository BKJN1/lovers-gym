import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { getExercise } from '../exercises'
import { e1rm, workoutStats } from '../engine/progression'
import { Card, fmtKg, RATING, Spark } from '../ui'

export function History({ onOpen }: { onOpen: (id: string) => void }) {
  const [tab, setTab] = useState<'workouts' | 'progress'>('workouts')
  const data = useLiveQuery(async () => {
    const workouts = (await db.workouts.toArray()).filter((w) => w.endedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    const states = await db.states.toArray()
    return { workouts, states }
  })
  if (!data) return null
  const { workouts, states } = data

  // e1RM по упражнениям во времени
  const series = new Map<string, number[]>()
  for (const w of [...workouts].reverse()) {
    for (const ex of w.exercises) {
      let best: number | null = null
      for (const s of ex.sets) if (s.done && s.weightKg && s.reps) {
        const v = e1rm(s.weightKg, s.reps)
        if (v != null && (best == null || v > best)) best = v
      }
      if (best != null) series.set(ex.exerciseId, [...(series.get(ex.exerciseId) ?? []), best])
    }
  }

  return (
    <div className="screen">
      <h2>История</h2>
      <div className="seg">
        <button className={tab === 'workouts' ? 'on' : ''} onClick={() => setTab('workouts')}><b>Тренировки</b></button>
        <button className={tab === 'progress' ? 'on' : ''} onClick={() => setTab('progress')}><b>Прогресс</b></button>
      </div>

      {tab === 'workouts' && (
        <>
          {workouts.length === 0 && <p className="muted">Пока пусто. Первая тренировка появится здесь.</p>}
          {workouts.map((w) => {
            const st = workoutStats(w)
            const r = w.rating ? RATING[w.rating] : null
            return (
              <Card key={w.id}>
                <button className="row-btn" onClick={() => onOpen(w.id)}>
                  <div>
                    <b>{new Date(w.startedAt).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' })}</b> · день {w.dayLabel}
                    {w.isDeload ? ' · разгрузка' : ''}
                    <div className="muted small">
                      {st.durationMin} мин · {st.setsDone} подх. · {st.tonnageKg} кг · {Math.round(st.completion * 100)} %
                    </div>
                  </div>
                  {r && <span className={`chip ${r.cls}`}>{r.icon} {r.label}</span>}
                </button>
              </Card>
            )
          })}
        </>
      )}

      {tab === 'progress' && (
        <Card>
          <div className="label">Рабочие веса и оценка максимума (e1RM)</div>
          {states.filter((s) => s.weightKg != null).length === 0 && <p className="muted small">Появится после первой тренировки.</p>}
          {states
            .filter((s) => s.weightKg != null)
            .map((s) => {
              const vals = series.get(s.exerciseId) ?? []
              return (
                <div key={s.exerciseId} className="prog-row">
                  <div>
                    <b>{getExercise(s.exerciseId).name}</b>
                    <div className="muted small">
                      сейчас {fmtKg(s.weightKg)} кг{s.type === 'double' ? ` × ${s.repTarget}` : ''}
                      {vals.length ? ` · e1RM ${fmtKg(vals.at(-1))} (лучший ${fmtKg(Math.max(...vals))})` : ''}
                    </div>
                  </div>
                  <Spark values={vals} />
                </div>
              )
            })}
        </Card>
      )}
    </div>
  )
}
