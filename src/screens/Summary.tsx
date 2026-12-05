import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { getExercise } from '../exercises'
import { workoutStats } from '../engine/progression'
import { Card, fmtKg, RATING } from '../ui'

const KIND_ICON = { up: '⬆️', reps: '➕', same: '➖', down: '⬇️', calibrated: '📌', skip: '⏭️' } as const

export function Summary({ id, onClose }: { id: string; onClose: () => void }) {
  const data = useLiveQuery(async () => {
    const w = await db.workouts.get(id)
    const prev = (await db.workouts.toArray())
      .filter((x) => x.endedAt && x.id !== id && x.dayLabel === w?.dayLabel && x.startedAt < (w?.startedAt ?? ''))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
    return { w, prev }
  }, [id])
  if (!data?.w) return null
  const { w, prev } = data
  const st = workoutStats(w)
  const pst = prev ? workoutStats(prev) : null
  const r = w.rating ? RATING[w.rating] : null
  const diff = pst ? st.tonnageKg - pst.tonnageKg : null

  return (
    <div className="screen">
      {r && (
        <Card className={`verdict ${r.cls}`}>
          <div className="big-icon">{r.icon}</div>
          <h2>{r.label}</h2>
          <p>{w.ratingReason}</p>
        </Card>
      )}

      <div className="stats">
        <div><b>{st.durationMin}</b><span>мин</span></div>
        <div><b>{st.setsDone}</b><span>подходов</span></div>
        <div><b>{st.tonnageKg}</b><span>кг тоннаж</span></div>
        <div><b>{Math.round(st.completion * 100)}%</b><span>плана</span></div>
      </div>
      {diff != null && (
        <p className="muted small center">
          Тоннаж vs прошлый день {w.dayLabel}: {diff >= 0 ? '+' : ''}{diff} кг
        </p>
      )}

      {!!w.prs?.length && (
        <Card>
          <div className="label">🏆 Рекорды (оценка максимума)</div>
          {w.prs.map((p) => (
            <div key={p.exerciseId} className="li">
              {getExercise(p.exerciseId).name}: {fmtKg(p.prev)} → <b>{fmtKg(p.e1rm)} кг</b>
            </div>
          ))}
        </Card>
      )}

      <Card>
        <div className="label">В следующий раз</div>
        {(w.suggestions ?? []).map((s) => (
          <div key={s.exerciseId} className="sugg">
            <div>
              {KIND_ICON[s.kind]} <b>{getExercise(s.exerciseId).name}</b>
              <span className="tgt">
                {s.toWeightKg != null ? ` ${fmtKg(s.toWeightKg)} кг` : ''} × {s.toReps}
              </span>
            </div>
            <div className="muted small">{s.reason}</div>
          </div>
        ))}
      </Card>

      <button className="primary big" onClick={onClose}>Готово</button>
    </div>
  )
}
