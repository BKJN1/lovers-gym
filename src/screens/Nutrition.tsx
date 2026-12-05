import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, localDate } from '../db'
import { nutritionTargets, GOAL_LABEL } from '../engine/nutrition'
import { saveBodyWeight, saveCheckin } from '../actions'
import { Card, RATING, Seg } from '../ui'
import type { CheckinStatus } from '../types'
import { g } from '../theme'

function dayOffset(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return localDate(d)
}

/** Карточка на главном экране: одно нажатие */
export function NutritionQuick() {
  const today = localDate()
  const data = useLiveQuery(async () => ({ profile: await db.profile.get('me'), c: await db.checkins.get(today) }), [today])
  if (!data?.profile) return null
  const t = nutritionTargets(data.profile)
  return (
    <Card>
      <div className="label" style={{ margin: 0 }}>{g(data.profile, 'Как поел сегодня?', 'Как поела сегодня?')}</div>
      <div className="muted small" style={{ fontWeight: 700 }}>
        Цель — {t.proteinGoodG} г белка{t.carbsGoodG ? ` и ${t.carbsGoodG} г углеводов` : ''}. Минимум — {t.proteinMinG} г белка.
      </div>
      <div className={`tri ${data.c?.status ? 'picked' : ''}`}>
        {(['good', 'ok', 'bad'] as const).map((s) => (
          <button key={s} className={`tri-btn ${RATING[s].cls} ${data.c?.status === s ? 'on' : ''}`} onClick={() => saveCheckin(s)}>
            {RATING[s].label}
          </button>
        ))}
      </div>
    </Card>
  )
}

export function Nutrition() {
  const [which, setWhich] = useState<'today' | 'yesterday'>(new Date().getHours() < 5 ? 'yesterday' : 'today')
  const date = which === 'today' ? localDate() : dayOffset(1)
  const [protein, setProtein] = useState('')
  const [carbs, setCarbs] = useState('')
  const [bw, setBw] = useState('')
  const data = useLiveQuery(async () => {
    const profile = await db.profile.get('me')
    const checkins = await db.checkins.toArray()
    const body = (await db.body.toArray()).sort((a, b) => b.date.localeCompare(a.date))
    return { profile, checkins, body }
  })
  if (!data?.profile) return null
  const t = nutritionTargets(data.profile)
  const map = new Map(data.checkins.map((c) => [c.date, c]))
  const current = map.get(date)
  const last14 = Array.from({ length: 14 }, (_, i) => dayOffset(13 - i))
  const last7 = last14.slice(7).map((d) => map.get(d)).filter(Boolean)
  const goodShare = last7.length ? Math.round((last7.filter((c) => c!.status === 'good').length / 7) * 100) : 0
  const num = (s: string) => {
    const v = parseFloat(s.replace(',', '.'))
    return Number.isFinite(v) ? v : undefined
  }

  async function save(status: CheckinStatus | null) {
    await saveCheckin(status, num(protein), num(carbs), date)
    setProtein('')
    setCarbs('')
  }

  return (
    <div className="screen">
      <h2>Питание</h2>
      <p className="muted small">
        Цель: {GOAL_LABEL[data.profile.goal]}. Нормы считаются от {t.refWeightKg} кг.
      </p>

      <Card>
        <Seg options={[{ value: 'today', label: 'Сегодня' }, { value: 'yesterday', label: 'Вчера' }]} value={which} onChange={setWhich} />
        <div className="norms">
          <div className="good">{RATING.good.icon} Хорошо: белок ≥ {t.proteinGoodG} г{t.carbsGoodG ? `, углеводы ≥ ${t.carbsGoodG} г` : ''}</div>
          <div className="ok">{RATING.ok.icon} Норм: белок ≥ {t.proteinMinG} г</div>
          <div className="bad">{RATING.bad.icon} Плохо: белка меньше {t.proteinMinG} г</div>
        </div>
        <div className="tri">
          {(['good', 'ok', 'bad'] as const).map((s) => (
            <button key={s} className={`tri-btn ${RATING[s].cls} ${current?.status === s ? 'on' : ''}`} onClick={() => save(s)}>
              <span>{RATING[s].icon}</span>
              {RATING[s].label}
            </button>
          ))}
        </div>
        <details>
          <summary>Знаю граммы — посчитай сам</summary>
          <div className="row2">
            <label className="field">Белок, г<input inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value)} /></label>
            <label className="field">Углеводы, г<input inputMode="numeric" value={carbs} onChange={(e) => setCarbs(e.target.value)} placeholder="необязательно" /></label>
          </div>
          <button className="primary" disabled={num(protein) == null} onClick={() => save(null)}>Сохранить</button>
        </details>
        {current && (
          <p className="muted small">
            Отмечено: {RATING[current.status].label}
            {current.proteinG != null ? ` (белок ${current.proteinG} г${current.carbsG != null ? `, углеводы ${current.carbsG} г` : ''})` : ''}
          </p>
        )}
      </Card>

      <Card>
        <div className="label">Последние 14 дней</div>
        <div className="dots">
          {last14.map((d) => {
            const c = map.get(d)
            return <span key={d} title={d} className={`dot ${c ? RATING[c.status].cls : ''}`} />
          })}
        </div>
        <p className="muted small">За неделю «хорошо»: {goodShare} % дней.</p>
      </Card>

      <Card>
        <div className="label">Вес тела</div>
        <div className="row2">
          <input inputMode="decimal" value={bw} onChange={(e) => setBw(e.target.value)} placeholder={`${data.profile.weightKg} кг`} />
          <button
            className="primary"
            disabled={num(bw) == null}
            onClick={async () => {
              await saveBodyWeight(num(bw)!)
              setBw('')
            }}
          >
            Записать
          </button>
        </div>
        {data.body.slice(0, 5).map((b) => (
          <div key={b.date} className="muted small">{b.date}: {b.weightKg} кг</div>
        ))}
        <p className="muted small">Взвешивайся утром натощак 2–3 раза в неделю — нормы пересчитаются по новому весу.</p>
      </Card>
    </div>
  )
}
