import { ask, tell } from '../dialog'
import { IconX } from '../icons'
import { useEffect, useRef, useState } from 'react'
import { EXERCISES, getExercise } from '../exercises'
import { buildPrescription } from '../engine/plan'
import { savePlan } from '../actions'
import { copyText } from '../exporter'
import { GOAL_LABEL } from '../engine/nutrition'
import { Card } from '../ui'
import { ExerciseAnim, ExerciseInfo, ExercisePicker, Modal } from './ExerciseInfo'
import type { Prescription, Profile, ProgramDay } from '../types'

interface Item {
  uid: string
  p: Prescription
}
interface DraftDay {
  uid: string
  name: string
  items: Item[]
}

let seq = 0
const nid = () => `k${++seq}`
const LETTERS = 'ABCDEFG'

function toDraft(days: ProgramDay[]): DraftDay[] {
  return days.map((d) => ({ uid: nid(), name: d.name ?? `День ${d.label}`, items: d.exercises.map((p) => ({ uid: nid(), p })) }))
}
/** Одно упражнение — максимум один раз в дне (иначе прогрессия по нему считается неправильно) */
function uniqueById<T>(list: T[], id: (x: T) => string): T[] {
  const seen = new Set<string>()
  return list.filter((x) => (seen.has(id(x)) ? false : (seen.add(id(x)), true)))
}
function fromDraft(d: DraftDay[]): ProgramDay[] {
  return d.map((x, i) => ({ label: LETTERS[i] ?? String(i + 1), name: x.name.trim() || `День ${LETTERS[i]}`, exercises: uniqueById(x.items, (it) => it.p.exerciseId).map((it) => it.p) }))
}

/** Редактор плана: перетаскивание за ⠿ (в том числе между днями), подходы, удаление, добавление */
export function PlanEditor({ profile, initial, tplId, title, onSaved, onBack, keepProgress }: {
  profile: Profile
  initial: ProgramDay[]
  tplId?: string
  title: string
  onSaved: () => void
  onBack?: () => void
  keepProgress?: boolean
}) {
  const [days, setDays] = useState<DraftDay[]>(() => toDraft(initial))
  const [drag, setDrag] = useState<string | null>(null)
  const [picker, setPicker] = useState<number | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [ai, setAi] = useState(false)
  const rows = useRef(new Map<string, HTMLElement>())
  const daysRef = useRef(days)
  daysRef.current = days

  // Перетаскивание: слушаем окно, чтобы палец не терялся при перестановке строк
  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      e.preventDefault()
      const y = e.clientY
      if (y < 90) window.scrollBy(0, -12)
      else if (y > window.innerHeight - 90) window.scrollBy(0, 12)
      const cur = daysRef.current
      // ищем последнюю строку (заголовок дня или упражнение), чья середина выше пальца
      let target: { d: number; i: number } = { d: 0, i: 0 }
      cur.forEach((day, d) => {
        const h = rows.current.get(day.uid)
        if (h && h.getBoundingClientRect().top < y) target = { d, i: 0 }
        let i = 0
        for (const it of day.items) {
          if (it.uid === drag) continue
          const el = rows.current.get(it.uid)
          if (el) {
            const r = el.getBoundingClientRect()
            if (r.top + r.height / 2 < y) target = { d, i: i + 1 }
          }
          i++
        }
      })
      // текущее положение
      let from = { d: -1, i: -1 }
      cur.forEach((day, d) => day.items.forEach((it, i) => it.uid === drag && (from = { d, i })))
      if (from.d < 0) return
      const without = cur.map((day) => ({ ...day, items: day.items.filter((it) => it.uid !== drag) }))
      const item = cur[from.d].items[from.i]
      // индекс без перетаскиваемого
      if (from.d === target.d && from.i === target.i) return
      // в другой день, где это упражнение уже есть, не переносим
      if (target.d !== from.d && cur[target.d].items.some((it) => it.p.exerciseId === item.p.exerciseId)) return
      without[target.d].items.splice(target.i, 0, item)
      setDays(without)
    }
    const up = () => setDrag(null)
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [drag])

  const patchDay = (d: number, fn: (x: DraftDay) => DraftDay) => setDays(days.map((x, i) => (i === d ? fn(x) : x)))
  const setRef = (k: string) => (el: HTMLElement | null) => {
    if (el) rows.current.set(k, el)
    else rows.current.delete(k)
  }
  const total = days.reduce((n, d) => n + d.items.length, 0)

  async function save() {
    const clean = days.filter((d) => d.items.length > 0)
    if (!clean.length) return void tell('Добавь хотя бы одно упражнение')
    await savePlan(fromDraft(clean), tplId, keepProgress)
    onSaved()
  }

  return (
    <div className="screen">
      <header>
        {onBack && <button className="link" onClick={onBack}>← Назад</button>}
        <h2>{title}</h2>
        <p className="muted small">Тяни за ⠿, чтобы поменять порядок или перенести в другой день. Нажми на название — как делать.</p>
      </header>

      {days.map((day, d) => (
        <Card key={day.uid} className="ed-day">
          <div className="ed-head" ref={setRef(day.uid)}>
            <span className="day-letter">{LETTERS[d]}</span>
            <input className="day-name" value={day.name} onChange={(e) => patchDay(d, (x) => ({ ...x, name: e.target.value }))} />
            {days.length > 1 && (
              <button className="del" aria-label="удалить день" onClick={async () => (await ask({ title: `Удалить «${day.name}»?`, text: 'Упражнения этого дня уберутся из плана.', ok: 'Удалить', danger: true })) && setDays((cur) => cur.filter((x) => x.uid !== day.uid))}><IconX /></button>
            )}
          </div>
          {day.items.length === 0 && <div className="muted small drop-hint">Перетащи сюда упражнение или добавь</div>}
          {day.items.map((it, i) => {
            const e = getExercise(it.p.exerciseId)
            return (
              <div key={it.uid} ref={setRef(it.uid)} className={`ed-row ${drag === it.uid ? 'dragging' : ''}`}>
                <span
                  className="handle"
                  onPointerDown={(ev) => {
                    ev.preventDefault()
                    setDrag(it.uid)
                  }}
                >
                  ⠿
                </span>
                <button className="ed-name" onClick={() => setInfo(e.id)}>
                  <ExerciseAnim ex={e} small />
                  <span>
                    {e.name}
                    <small className="muted">
                      {' '}
                      {it.p.repLow === it.p.repHigh ? it.p.repLow : `${it.p.repLow}–${it.p.repHigh}`} повт.
                    </small>
                  </span>
                </button>
                <div className="sets-mini">
                  <button onClick={() => patchDay(d, (x) => ({ ...x, items: x.items.map((y, j) => (j === i ? { ...y, p: { ...y.p, sets: Math.max(1, y.p.sets - 1) } } : y)) }))}>−</button>
                  <span>{it.p.sets}×</span>
                  <button onClick={() => patchDay(d, (x) => ({ ...x, items: x.items.map((y, j) => (j === i ? { ...y, p: { ...y.p, sets: Math.min(8, y.p.sets + 1) } } : y)) }))}>+</button>
                </div>
                <button className="del" aria-label="убрать упражнение" onClick={() => patchDay(d, (x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))}><IconX /></button>
              </div>
            )
          })}
          <button className="ghost small" onClick={() => setPicker(d)}>+ упражнение</button>
        </Card>
      ))}

      {days.length < 7 && (
        <button className="ghost" onClick={() => setDays([...days, { uid: nid(), name: `День ${LETTERS[days.length]}`, items: [] }])}>
          + добавить день
        </button>
      )}
      <button className="ghost" onClick={() => setAi(true)}>💬 Обсудить план с ИИ</button>
      <p className="muted small center">
        {days.length} трен. в неделю · {total} упражнений
      </p>
      <button className="primary big" onClick={save}>Сохранить план</button>

      {picker != null && (
        <ExercisePicker
          profile={profile}
          exclude={days[picker].items.map((x) => x.p.exerciseId)}
          onClose={() => setPicker(null)}
          onPick={(id) => {
            patchDay(picker, (x) => (x.items.some((it) => it.p.exerciseId === id) ? x : { ...x, items: [...x.items, { uid: nid(), p: buildPrescription(id, profile) }] }))
            setPicker(null)
          }}
        />
      )}
      {info && <ExerciseInfo id={info} onClose={() => setInfo(null)} />}
      {ai && (
        <AiDiscuss
          profile={profile}
          days={fromDraft(days)}
          onClose={() => setAi(false)}
          onApply={(nd) => {
            setDays(toDraft(nd))
            setAi(false)
          }}
        />
      )}
    </div>
  )
}

/** Обсуждение с ИИ: копируем запрос, вставляем ответ — план подставляется в редактор */
function AiDiscuss({ profile, days, onClose, onApply }: { profile: Profile; days: ProgramDay[]; onClose: () => void; onApply: (d: ProgramDay[]) => void }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const lib = EXERCISES.map((e) => `${e.id} — ${e.name}`).join('\n')
  const plan = days.map((d) => `${d.name}: ${d.exercises.map((p) => `${p.exerciseId} ${p.sets}×`).join(', ')}`).join('\n')
  const prompt = [
    'Помоги настроить мой план тренировок в зале. Обсуди со мной, задай вопросы, если нужно.',
    `Я: ${profile.sex === 'male' ? 'мужчина' : 'женщина'}, ${profile.age} лет, ${profile.heightCm} см, ${profile.weightKg} кг. Цель: ${GOAL_LABEL[profile.goal]}. Опыт: ${profile.experience === 'novice' ? 'новичок' : 'средний'}.`,
    profile.limits?.length ? `Ограничения: ${profile.limits.join(', ')}.` : '',
    profile.unavailable?.length ? `В зале нет: ${profile.unavailable.join(', ')}.` : '',
    '',
    'Текущий план:',
    plan,
    '',
    'Когда договоримся, дай итоговый план СТРОГО в таком JSON (только id из списка ниже):',
    '```json\n{"days":[{"name":"Ноги и ягодицы","exercises":[{"id":"hip_thrust","sets":4}]}]}\n```',
    '',
    'Упражнения, которые есть в приложении:',
    lib,
  ]
    .filter((x) => x !== '')
    .join('\n')

  function apply() {
    setErr('')
    try {
      const m = /\{[\s\S]*\}/.exec(text)
      if (!m) throw new Error('Не нашёл JSON в тексте')
      const data = JSON.parse(m[0]) as { days?: { name?: string; exercises?: { id: string; sets?: number }[] }[] }
      if (!Array.isArray(data.days) || !data.days.length) throw new Error('В JSON нет списка days')
      const ids = new Set(EXERCISES.map((e) => e.id))
      const unknown: string[] = []
      const nd: ProgramDay[] = data.days.slice(0, 7).map((d, i) => ({
        label: LETTERS[i],
        name: d.name || `День ${LETTERS[i]}`,
        exercises: uniqueById(d.exercises ?? [], (x) => x.id)
          .filter((x) => (ids.has(x.id) ? true : (unknown.push(x.id), false)))
          .map((x) => buildPrescription(x.id, profile, Math.min(8, Math.max(1, Math.round(x.sets ?? 3))))),
      }))
      if (unknown.length) setErr(`Пропущены неизвестные упражнения: ${unknown.join(', ')}`)
      onApply(nd.filter((d) => d.exercises.length))
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <Modal onClose={onClose} title="Обсудить с ИИ">
      <p className="muted small">1. Скопируй запрос и отправь в Claude или ChatGPT. 2. Обсуди. 3. Вставь сюда ответ с JSON — план подставится в редактор.</p>
      <button className="primary" onClick={async () => setCopied(await copyText(prompt))}>{copied ? 'Скопировано' : 'Скопировать запрос'}</button>
      <textarea className="paste" rows={6} placeholder="Вставь ответ ИИ…" value={text} onChange={(e) => setText(e.target.value)} />
      {err && <p className="warn">{err}</p>}
      <button className="ghost" disabled={!text.trim()} onClick={apply}>Подставить план</button>
    </Modal>
  )
}
