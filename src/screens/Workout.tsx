import { ask } from '../dialog'
import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { alternatives, getExercise } from '../exercises'
import { discardWorkout, finishWorkout, markUnavailable, replaceExercise, updateWorkout } from '../actions'
import { buildPrescription } from '../engine/plan'
import { ExerciseAnim, ExerciseInfo } from './ExerciseInfo'
import { roundStep, targetsFor, workoutStats } from '../engine/progression'
import { beep, cancelRestEnd, scheduleRestEnd, unlockAudio } from '../platform'
import { Card, fmtKg, Stepper } from '../ui'
import { IconBack, IconCheck, IconMore, IconX } from '../icons'
import { g } from '../theme'
import type { LoggedExercise, Workout as W } from '../types'

const REST_KEY = 'podhod.restEnd'
const REST_TOTAL_KEY = 'podhod.restTotal'

function useRestTimer() {
  const [endAt, setEndAt] = useState<number | null>(() => Number(localStorage.getItem(REST_KEY)) || null)
  const [now, setNow] = useState(Date.now())
  const [total, setTotal] = useState<number>(() => Number(localStorage.getItem(REST_TOTAL_KEY)) || 90)
  const fired = useRef(false)
  const autoStop = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearAutoStop = () => {
    if (autoStop.current) clearTimeout(autoStop.current)
    autoStop.current = null
  }
  useEffect(() => clearAutoStop, [])
  useEffect(() => {
    if (!endAt) return
    fired.current = false
    const t = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (n >= endAt && !fired.current) {
        fired.current = true
        beep()
        clearAutoStop()
        autoStop.current = setTimeout(() => stop(), 4000)
      }
    }, 250)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endAt])
  function start(sec: number, keepTotal = false) {
    clearAutoStop()
    const e = Date.now() + sec * 1000
    localStorage.setItem(REST_KEY, String(e))
    if (!keepTotal) {
      localStorage.setItem(REST_TOTAL_KEY, String(sec))
      setTotal(sec)
    }
    setEndAt(e)
    setNow(Date.now())
    void scheduleRestEnd(new Date(e))
  }
  function stop() {
    clearAutoStop()
    localStorage.removeItem(REST_KEY)
    setEndAt(null)
    void cancelRestEnd()
  }
  function add(sec: number) {
    if (!endAt) return
    const nextLeft = Math.max(0, Math.round((endAt - Date.now()) / 1000) + sec)
    if (nextLeft > total) {
      localStorage.setItem(REST_TOTAL_KEY, String(nextLeft))
      setTotal(nextLeft)
    }
    start(nextLeft, true)
  }
  const left = endAt ? Math.max(0, Math.ceil((endAt - now) / 1000)) : null
  return { left, total, start, stop, add }
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function Workout({ id, onFinished, onCancel }: { id: string; onFinished: (id: string) => void; onCancel: () => void }) {
  const data = useLiveQuery(async () => {
    const [w, profile, all] = await Promise.all([db.workouts.get(id), db.profile.get('me'), db.workouts.toArray()])
    return { w, profile, history: all.filter((x) => x.endedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt)) }
  }, [id])
  const rest = useRestTimer()
  const [menu, setMenu] = useState<number | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const finishing = useRef(false)
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flash = (m: string) => {
    setNote(m)
    if (noteTimer.current) clearTimeout(noteTimer.current)
    noteTimer.current = setTimeout(() => setNote(''), 3500)
  }
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30_000)
    return () => clearInterval(t)
  }, [])

  if (!data?.w || !data.profile) return null
  const { w, profile, history } = data

  const update = (fn: (w: W) => void) => void updateWorkout(w.id, fn)

  const lastTime = (exId: string) => {
    for (const h of history) {
      const ex = h.exercises.find((e) => e.exerciseId === exId && !e.skipped)
      if (ex) {
        const sets = ex.sets.filter((s) => s.done)
        if (sets.length) return sets.map((s) => `${fmtKg(s.weightKg)}×${s.reps}`).join(', ')
      }
    }
    return null
  }

  /** Заменить упражнение в текущей тренировке (вес — из истории нового упражнения) */
  async function swapInWorkout(i: number, newId: string) {
    const program = await db.program.get('active')
    const old = w!.exercises[i]
    const p = program?.days[w!.dayIdx]?.exercises.find((x) => x.exerciseId === newId) ?? buildPrescription(newId, profile!, old.prescription.sets)
    const state = await db.states.get(newId)
    // как при старте тренировки: учитываем разгрузку и снижение после перерыва
    const t = state ? targetsFor(state, p, profile!, w!.isDeload, new Date()) : null
    const weight = t?.weightKg ?? null
    const reps = t?.reps ?? p.repLow
    const n = old.plannedSets ?? old.sets.length
    await updateWorkout(w!.id, (c) => {
      c.exercises[i] = {
        exerciseId: newId,
        prescription: p,
        skipped: false,
        pain: false,
        plannedSets: n,
        sets: Array.from({ length: n }, () => ({ targetWeightKg: weight, targetReps: reps, weightKg: weight, reps, done: false })),
      }
    })
    setMenu(null)
  }

  /** Действие из меню: закрыть меню, выполнить, показать, что получилось (или ошибку) */
  async function act(fn: () => Promise<string>) {
    setMenu(null)
    try {
      flash(await fn())
    } catch (e) {
      flash(`Не получилось: ${(e as Error)?.message ?? e}`)
    }
  }

  const st = workoutStats(w)
  const elapsed = Math.round((Date.now() - new Date(w.startedAt).getTime()) / 60000)

  async function finish() {
    if (finishing.current) return
    const undone = w.exercises.reduce((n, e) => n + (e.skipped ? 0 : e.sets.filter((s) => !s.done).length), 0)
    if (undone) {
      finishing.current = true
      const yes = await ask({ title: 'Завершить тренировку?', text: `Не отмечено подходов: ${undone}. Они засчитаются как невыполненные.`, ok: 'Завершить', cancel: 'Продолжить' })
      finishing.current = false
      if (!yes) return
    }
    finishing.current = true
    try {
      rest.stop()
      await finishWorkout(w.id)
      onFinished(w.id)
    } finally {
      finishing.current = false
    }
  }

  return (
    <div className="screen workout">
      <header className="wk-head">
        <button
          className="icon"
          aria-label="Отменить тренировку"
          onClick={async () => {
            if (await ask({ title: 'Отменить тренировку?', text: 'Она удалится без сохранения, прогресс не засчитается.', ok: 'Удалить', cancel: 'Остаться', danger: true })) {
              rest.stop()
              await discardWorkout(w.id)
              onCancel()
            }
          }}
        >
          <IconBack />
        </button>
        <div className="mid">
          <b>{w.dayName ?? `День ${w.dayLabel}`}{w.isDeload ? ' · разгрузка' : ''}</b>
          <span className="muted small">{elapsed} мин · подходов {st.setsDone}</span>
        </div>
        <button className="dark" onClick={finish}>Готово</button>
      </header>

      {rest.left != null && (
        <div className={`rest ${rest.left === 0 ? 'done' : ''}`} role="timer">
          <svg className="ring" viewBox="0 0 52 52" aria-hidden="true">
            <circle className="track" cx="26" cy="26" r="22" fill="none" strokeWidth="5" />
            <circle className="prog" cx="26" cy="26" r="22" fill="none" strokeWidth="5" strokeLinecap="round" strokeDasharray={138.2} strokeDashoffset={138.2 * (1 - rest.left / Math.max(1, rest.total))} transform="rotate(-90 26 26)" />
          </svg>
          <div className="txt">
            <small>{rest.left === 0 ? 'Пора!' : 'Отдых'}</small>
            <b>{mmss(rest.left)}</b>
          </div>
          <button className="adj" onClick={() => rest.add(-15)} aria-label="минус 15 секунд">−15</button>
          <button className="adj" onClick={() => rest.add(15)} aria-label="плюс 15 секунд">+15</button>
          <button className="skip" onClick={rest.stop}>Пропустить</button>
        </div>
      )}

      {w.exercises.map((ex, i) => (
        <ExerciseCard
          key={`${ex.exerciseId}-${i}`}
          ex={ex}
          step={roundStep(ex.exerciseId, profile)}
          last={lastTime(ex.exerciseId)}
          menuOpen={menu === i}
          unavailable={profile.unavailable ?? []}
          inWorkout={w.exercises.map((x) => x.exerciseId)}
          onMenu={() => setMenu(menu === i ? null : i)}
          onSet={(j, patch) =>
            update((c) => {
              const e = c.exercises[i]
              const s = e?.exerciseId === ex.exerciseId ? e.sets[j] : undefined
              if (!s) return
              Object.assign(s, patch)
              // новый вес переносим на следующие неотмеченные подходы
              if (patch.weightKg !== undefined) for (const n of c.exercises[i].sets.slice(j + 1)) if (!n.done) n.weightKg = patch.weightKg
            })
          }
          onToggle={(j) => {
            unlockAudio()
            if (!ex.sets[j]) return
            const done = !ex.sets[j].done
            update((c) => {
              const e = c.exercises[i]
              const s = e?.exerciseId === ex.exerciseId ? e.sets[j] : undefined
              // ставим именно то, что человек хотел в момент тапа: повторный тап не отменит отметку
              if (!s || s.done === done) return
              s.done = done
              s.doneAt = s.done ? new Date().toISOString() : undefined
              if (s.done) c.exercises[i].skipped = false
            })
            if (done) rest.start(ex.prescription.restSec)
          }}
          onRemoveSet={(j) => {
            const expected = ex.sets.length
            update((c) => {
              const e = c.exercises[i]
              // двойной тап по × или устаревший номер подхода — ничего не удаляем
              if (e?.exerciseId !== ex.exerciseId || e.sets.length !== expected || !e.sets[j]) return
              e.sets.splice(j, 1)
            })
          }}
          onAddSet={() =>
            update((c) => {
              if (c.exercises[i]?.exerciseId !== ex.exerciseId) return
              const prev = c.exercises[i].sets.at(-1)
              c.exercises[i].sets.push({ targetWeightKg: prev?.targetWeightKg ?? null, targetReps: prev?.targetReps ?? ex.prescription.repLow, weightKg: prev?.weightKg ?? null, reps: prev?.reps ?? ex.prescription.repLow, done: false })
            })
          }
          onSkip={() =>
            act(async () => {
              await updateWorkout(w.id, (c) => {
                c.exercises[i].skipped = !c.exercises[i].skipped
              })
              return ex.skipped ? 'Упражнение вернул' : 'Пропущено — цель на следующий раз не изменится'
            })
          }
          onPain={() =>
            act(async () => {
              await updateWorkout(w.id, (c) => {
                c.exercises[i].pain = !c.exercises[i].pain
              })
              return ex.pain ? 'Отметку боли снял' : 'Отметил боль — в следующий раз вес будет ниже'
            })
          }
          onReplace={(newId) =>
            act(async () => {
              const exIdx = (await db.program.get('active'))?.days[w.dayIdx]?.exercises.findIndex((p) => p.exerciseId === ex.exerciseId) ?? -1
              if (exIdx >= 0) await replaceExercise(w.dayIdx, exIdx, newId)
              await swapInWorkout(i, newId)
              return `Заменил на «${getExercise(newId).name}»`
            })
          }
          onNoEquipment={() =>
            act(async () => {
              const repl = await markUnavailable(ex.exerciseId)
              if (repl && w.exercises.some((x, k) => k !== i && x.exerciseId === repl)) {
                await updateWorkout(w.id, (c) => {
                  c.exercises[i].skipped = true
                })
                return `Запомнил, что этого нет в зале. «${getExercise(repl).name}» уже есть в тренировке — это пропускаю`
              }
              if (repl) {
                await swapInWorkout(i, repl)
                return `Запомнил, что этого нет в зале. Заменил на «${getExercise(repl).name}»`
              }
              await updateWorkout(w.id, (c) => {
                c.exercises[i].skipped = true
              })
              return 'Запомнил, что этого нет в зале. Замены не нашлось — пропускаю'
            })
          }
          onInfo={() => setInfo(ex.exerciseId)}
          doneLabel={g(profile, 'Сделал', 'Сделала')}
        />
      ))}

      {note && <div className="toast" role="status">{note}</div>}
      {info && <ExerciseInfo id={info} onClose={() => setInfo(null)} />}
    </div>
  )
}

function ExerciseCard(props: {
  ex: LoggedExercise
  step: number
  last: string | null
  menuOpen: boolean
  onMenu: () => void
  onSet: (j: number, patch: { weightKg?: number | null; reps?: number | null }) => void
  onToggle: (j: number) => void
  onRemoveSet: (j: number) => void
  onAddSet: () => void
  onSkip: () => void
  onPain: () => void
  onReplace: (id: string) => void
  onNoEquipment: () => void
  onInfo: () => void
  unavailable: string[]
  inWorkout: string[]
  doneLabel: string
}) {
  const { ex, step } = props
  const e = getExercise(ex.exerciseId)
  const p = ex.prescription
  const t = ex.sets[0]
  const firstTodo = ex.sets.findIndex((s) => !s.done)
  // какой подход раскрыт для ввода: выбранный вручную, иначе первый несделанный
  const [picked, setPicked] = useState<number | null>(null)
  // двойной тап по «Сделал»: второй тап пришёлся бы уже на следующий подход — игнорируем его
  const lastDoneTap = useRef(0)
  const cur = picked != null && picked < ex.sets.length && !ex.sets[picked].done ? picked : firstTodo
  const kg = (v: number | null) => (v == null ? '—' : `${fmtKg(v)} кг`)
  const line = (s: { weightKg: number | null; reps: number | null }) => (s.weightKg == null ? `${s.reps ?? '—'} повт` : `${fmtKg(s.weightKg)} кг × ${s.reps ?? '—'}`)
  return (
    <Card className={`ex ${ex.skipped ? 'skipped' : ''}`}>
      <div className="ex-head">
        <button className="ex-title" onClick={props.onInfo}>
          <ExerciseAnim ex={e} small />
          <div>
            <h2 style={{ fontSize: 18 }}>{e.name}</h2>
            <div className="ex-sub">
              {ex.plannedSets ?? ex.sets.length} × {p.type === 'double' ? `${p.repLow}–${p.repHigh}` : t?.targetReps ?? p.repLow}
              {' · '}
              {t?.targetWeightKg == null ? 'подбери вес' : kg(t.targetWeightKg)}
            </div>
          </div>
        </button>
        <button className="icon" onClick={props.onMenu} aria-label="Меню упражнения" aria-expanded={props.menuOpen}>
          <IconMore />
        </button>
      </div>
      {props.last && <div className="muted small">В прошлый раз: {props.last}</div>}
      {t?.targetWeightKg == null && !ex.skipped && <div className="muted small">Подбери вес, чтобы в запасе оставалось 2–3 повтора.</div>}
      {ex.pain && <div className="warn small">Отмечена боль</div>}

      {props.menuOpen && (
        <div className="ex-menu">
          <button onClick={props.onSkip}>{ex.skipped ? 'Вернуть упражнение' : 'Пропустить упражнение'}</button>
          <button onClick={props.onPain}>{ex.pain ? 'Снять отметку боли' : 'Было больно'}</button>
          <button onClick={props.onNoEquipment}>Нет в зале / занято надолго — заменить и запомнить</button>
          <div className="muted small">Заменить на:</div>
          <div className="alts">
            {alternatives(ex.exerciseId, props.unavailable).filter((a) => !props.inWorkout.includes(a.id)).slice(0, 5).map((a) => (
              <button key={a.id} onClick={() => props.onReplace(a.id)}>{a.name}</button>
            ))}
          </div>
        </div>
      )}

      {!ex.skipped && (
        <div className="sets">
          {ex.sets.map((s, j) =>
            j === cur ? (
              <div key={j} className="set-cur">
                <div className="top">
                  <span>Подход {j + 1}</span>
                  <button className="del" onClick={() => props.onRemoveSet(j)} aria-label={`Убрать подход ${j + 1}`}>
                    <IconX />
                  </button>
                </div>
                <div className="row">
                  <Stepper value={s.weightKg} step={step || 1} onChange={(v) => props.onSet(j, { weightKg: v })} suffix="кг" placeholder="вес" label="Вес" />
                  <Stepper value={s.reps} step={1} onChange={(v) => props.onSet(j, { reps: v })} suffix="повт" label="Повторы" />
                </div>
                <button
                  className="primary big"
                  onClick={() => {
                    const now = Date.now()
                    if (now - lastDoneTap.current < 700) return
                    lastDoneTap.current = now
                    setPicked(null)
                    props.onToggle(j)
                  }}
                >
                  {props.doneLabel}
                </button>
              </div>
            ) : s.done ? (
              <div key={j} className="set-line">
                <span className="n">{j + 1}</span>
                <span className="v">{line(s)}</span>
                <button className="del" onClick={() => props.onRemoveSet(j)} aria-label={`Убрать подход ${j + 1}`}>
                  <IconX />
                </button>
                <button className="done-btn" onClick={() => props.onToggle(j)} aria-label={`Подход ${j + 1} сделан. Нажми, чтобы снять отметку`}>
                  <IconCheck />
                </button>
              </div>
            ) : (
              <div key={j} className="set-line todo">
                <span className="n">{j + 1}</span>
                <button className="v" onClick={() => setPicked(j)}>{line(s)}</button>
                <button className="del" onClick={() => props.onRemoveSet(j)} aria-label={`Убрать подход ${j + 1}`}>
                  <IconX />
                </button>
              </div>
            ),
          )}
          <button className="add-set" onClick={props.onAddSet}>+ подход</button>
        </div>
      )}
      {ex.skipped && <p className="muted small">Пропущено — цель на следующий раз не изменится.</p>}
    </Card>
  )
}
