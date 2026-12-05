import { useEffect, useState } from 'react'
import { buildDays, DAYS_WORD, recommendPlans } from '../engine/plan'
import { saveProfile } from '../actions'
import { getExercise } from '../exercises'
import { Card, Seg } from '../ui'
import { PlanEditor } from './PlanEditor'
import type { Focus, Limit, Profile, ProgramDay } from '../types'

/** «Обсуждение» плана: вопросы → рекомендация с объяснением и альтернативы → редактор */
export function PlanWizard({ profile, onDone, onCancel }: { profile: Profile; onDone: () => void; onCancel?: () => void }) {
  const [step, setStep] = useState<'ask' | 'choose' | 'edit'>('ask')
  const [days, setDays] = useState(profile.daysPerWeek ?? 3)
  const [minutes, setMinutes] = useState(profile.sessionMin ?? 60)
  const [focus, setFocus] = useState<Focus>(profile.focus ?? (profile.sex === 'female' ? 'glutes' : 'balanced'))
  const [limits, setLimits] = useState<Limit[]>(profile.limits ?? [])
  const [open, setOpen] = useState<string | null>(null)
  const [chosen, setChosen] = useState<{ tplId: string; days: ProgramDay[] } | null>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  const prof: Profile = { ...profile, daysPerWeek: days, sessionMin: minutes, focus, limits }
  const options = recommendPlans({ ...prof, daysPerWeek: days, focus })

  if (step === 'edit' && chosen) {
    return <PlanEditor profile={prof} initial={chosen.days} tplId={chosen.tplId} title="Настрой под себя" onSaved={onDone} onBack={() => setStep('choose')} keepProgress={!!onCancel} />
  }

  if (step === 'choose') {
    return (
      <div className="screen">
        <header>
          <button className="link" onClick={() => setStep('ask')}>← Назад</button>
          <h2>Какой план?</h2>
          <p className="muted small">Первый — мой совет. Нажми на вариант, чтобы увидеть упражнения. Дальше его можно будет поменять как угодно.</p>
        </header>
        {options.map((o) => {
          const built = open === o.tpl.id ? buildDays(o.tpl.id, prof) : null
          return (
            <Card key={o.tpl.id} className={`opt ${o.recommended ? 'rec' : ''}`}>
              <button className="row-btn" onClick={() => setOpen(open === o.tpl.id ? null : o.tpl.id)}>
                <div>
                  {o.recommended && <span className="badge good-badge">Рекомендую</span>}
                  <h3>{o.tpl.name}</h3>
                  <div className="muted small">{DAYS_WORD(o.tpl.days.length)} в неделю · {o.tpl.days.map((d) => d[1]).join(' · ')}</div>
                </div>
                <span className="muted">{open === o.tpl.id ? '▴' : '▾'}</span>
              </button>
              <p className="small reason">{o.reason}</p>
              {built && (
                <>
                  {built.map((d) => (
                    <div key={d.label} className="li">
                      <b>{d.name}:</b> {d.exercises.map((p) => `${getExercise(p.exerciseId).name} ${p.sets}×`).join(', ')}
                    </div>
                  ))}
                  <button className="primary" onClick={() => { setChosen({ tplId: o.tpl.id, days: built }); setStep('edit') }}>
                    Выбрать и настроить
                  </button>
                </>
              )}
            </Card>
          )
        })}
      </div>
    )
  }

  return (
    <div className="screen">
      <header>
        {onCancel && <button className="link" onClick={onCancel}>← Назад</button>}
        <h2>Обсудим план</h2>
        <p className="muted small">Пара вопросов — и предложу подходящий вариант.</p>
      </header>
      <Card>
        <div className="label">Сколько раз в неделю реально ходишь?</div>
        <Seg options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))} value={String(days)} onChange={(v) => setDays(Number(v))} compact />
        <div className="label">Сколько длится тренировка?</div>
        <Seg options={[45, 60, 75, 90].map((n) => ({ value: String(n), label: `${n} мин` }))} value={String(minutes)} onChange={(v) => setMinutes(Number(v))} compact />
      </Card>
      <Card>
        <div className="label">На что упор?</div>
        <Seg
          options={[
            { value: 'balanced', label: 'Всё ровно' },
            { value: 'glutes', label: 'Ягодицы и ноги' },
            { value: 'upper', label: 'Верх тела' },
            { value: 'arms', label: 'Руки' },
          ]}
          value={focus}
          onChange={setFocus}
        />
      </Card>
      <Card>
        <div className="label">Что-то беспокоит?</div>
        {(
          [
            ['knee', 'Колени'],
            ['back', 'Поясница / спина'],
            ['shoulder', 'Плечи'],
          ] as [Limit, string][]
        ).map(([k, l]) => (
          <label key={k} className="check">
            <input type="checkbox" checked={limits.includes(k)} onChange={(e) => setLimits(e.target.checked ? [...limits, k] : limits.filter((x) => x !== k))} />
            {l}
          </label>
        ))}
        <p className="muted small">Уберу упражнения, которые это сильно нагружают. При боли лучше сначала к врачу.</p>
      </Card>
      <button
        className="primary big"
        onClick={async () => {
          await saveProfile(prof)
          setOpen(options[0].tpl.id)
          setStep('choose')
        }}
      >
        Показать варианты
      </button>
    </div>
  )
}
