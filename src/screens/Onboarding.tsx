import { useState } from 'react'
import { saveProfile } from '../actions'
import { Card, Seg } from '../ui'
import type { Experience, Goal, Profile, Sex } from '../types'

const HEALTH_QUESTIONS = [
  'Врач говорил, что у вас проблемы с сердцем или давлением?',
  'Бывает боль в груди, головокружение или потеря сознания при нагрузке?',
  'Есть травма или болезнь суставов/спины, которая может обостриться от тренировок?',
]

export function Onboarding({ initial, onDone }: { initial?: Profile; onDone?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [sex, setSex] = useState<Sex | null>(initial?.sex ?? null)
  const [age, setAge] = useState(initial ? String(initial.age) : '')
  const [height, setHeight] = useState(initial ? String(initial.heightCm) : '')
  const [weight, setWeight] = useState(initial ? String(initial.weightKg) : '')
  const [goal, setGoal] = useState<Goal | null>(initial?.goal ?? null)
  const [exp, setExp] = useState<Experience | null>(initial?.experience ?? null)
  const [barbell, setBarbell] = useState(String(initial?.barbellStepKg ?? 2.5))
  const [dumbbell, setDumbbell] = useState(String(initial?.dumbbellStepKg ?? 2))
  const [machine, setMachine] = useState(String(initial?.machineStepKg ?? 5))
  const [health, setHealth] = useState<boolean[]>(HEALTH_QUESTIONS.map(() => false))
  const [err, setErr] = useState('')

  const num = (s: string) => parseFloat(s.replace(',', '.'))

  async function submit() {
    const a = num(age)
    const h = num(height)
    const w = num(weight)
    if (!sex || !goal || !exp) return setErr('Выберите пол, цель и опыт')
    if (!(a >= 12 && a <= 90) || !(h >= 120 && h <= 230) || !(w >= 30 && w <= 250)) return setErr('Проверьте возраст, рост и вес')
    const profile: Profile = {
      ...initial,
      id: 'me',
      name: name.trim(),
      sex,
      age: a,
      heightCm: h,
      weightKg: w,
      goal,
      experience: exp,
      barbellStepKg: num(barbell) || 2.5,
      dumbbellStepKg: num(dumbbell) || 2,
      machineStepKg: num(machine) || 5,
      checkinHour: initial?.checkinHour ?? 21,
      createdAt: initial?.createdAt ?? new Date().toISOString(),
    }
    await saveProfile(profile)
    onDone?.()
  }

  const risky = health.some(Boolean)

  return (
    <div className="screen">
      {!initial && (
        <header className="hero">
          <h1>Lovers Gym</h1>
          <p>Ответь на пару вопросов — потом вместе подберём план тренировок. Всё хранится только на этом телефоне.</p>
        </header>
      )}
      {initial && <h2>Профиль</h2>}

      <Card>
        <label className="field">
          Имя (необязательно)
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Как к тебе обращаться" />
        </label>
        <div className="label">Пол</div>
        <Seg options={[{ value: 'male', label: 'Мужской' }, { value: 'female', label: 'Женский' }]} value={sex} onChange={setSex} />
        <div className="row3">
          <label className="field">Возраст<input inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} /></label>
          <label className="field">Рост, см<input inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value)} /></label>
          <label className="field">Вес, кг<input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} /></label>
        </div>
      </Card>

      <Card>
        <div className="label">Цель</div>
        <Seg
          options={[
            { value: 'mass', label: 'Набор массы', hint: 'мышцы + вес' },
            { value: 'fat_loss', label: 'Сброс жира', hint: 'сохранить мышцы' },
            { value: 'strength', label: 'Сила', hint: 'поднимать больше' },
            { value: 'general', label: 'Общая форма', hint: 'здоровье, тонус' },
          ]}
          value={goal}
          onChange={setGoal}
        />
        <div className="label">Опыт в зале</div>
        <Seg
          options={[
            { value: 'novice', label: 'Новичок', hint: 'до ~6 мес. регулярно' },
            { value: 'intermediate', label: 'Средний', hint: 'больше полугода' },
          ]}
          value={exp}
          onChange={setExp}
        />
      </Card>

      <Card>
        <div className="label">Шаг весов в твоём зале, кг</div>
        <div className="row3">
          <label className="field">Штанга<input inputMode="decimal" value={barbell} onChange={(e) => setBarbell(e.target.value)} /></label>
          <label className="field">Гантели<input inputMode="decimal" value={dumbbell} onChange={(e) => setDumbbell(e.target.value)} /></label>
          <label className="field">Тренажёры<input inputMode="decimal" value={machine} onChange={(e) => setMachine(e.target.value)} /></label>
        </div>
        <p className="muted small">Штанга 2,5 = два блина по 1,25 кг. Если нет маленьких блинов — поставь 5.</p>
      </Card>

      {!initial && (
        <Card>
          <div className="label">Здоровье</div>
          {HEALTH_QUESTIONS.map((q, i) => (
            <label key={q} className="check">
              <input type="checkbox" checked={health[i]} onChange={(e) => setHealth(health.map((x, j) => (j === i ? e.target.checked : x)))} />
              {q}
            </label>
          ))}
          {risky && <p className="warn">Перед началом тренировок лучше показаться врачу. Приложение — не медицинский совет.</p>}
        </Card>
      )}

      {err && <p className="warn">{err}</p>}
      <button className="primary big" onClick={submit}>
        {initial ? 'Сохранить' : 'Дальше — план'}
      </button>
    </div>
  )
}
