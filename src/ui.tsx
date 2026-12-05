import { useEffect, useState, type ReactNode } from 'react'
import { IconCheck, IconDown, IconFlat } from './icons'

export const fmtKg = (n: number | null | undefined) => (n == null ? '—' : String(Math.round(n * 100) / 100).replace('.', ','))

export function Stepper({ value, step, onChange, suffix, placeholder, label }: { value: number | null; step: number; onChange: (v: number | null) => void; suffix?: string; placeholder?: string; label?: string }) {
  const [text, setText] = useState(value == null ? '' : String(value).replace('.', ','))
  useEffect(() => setText(value == null ? '' : String(value).replace('.', ',')), [value])
  // то, что сейчас написано в поле (могли вписать и сразу нажать «+», не уходя из поля)
  const typed = () => {
    const v = parseFloat(text.replace(',', '.'))
    return Number.isFinite(v) ? v : null
  }
  const bump = (d: number) => onChange(Math.max(0, Math.round(((typed() ?? value ?? 0) + d) * 100) / 100))
  return (
    <div className="stepper">
      <button type="button" onClick={() => bump(-step)} aria-label={`${label ?? ''} меньше`}>−</button>
      <div className="val">
      <input
        aria-label={label}
        inputMode="decimal"
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          // сохраняем, только если значение правда изменилось — просто тап в поле ничего не трогает
          const v = typed()
          if (v !== value) onChange(v)
        }}
        onFocus={(e) => e.target.select()}
      />
      {suffix && <span className="suffix">{suffix}</span>}
      </div>
      <button type="button" onClick={() => bump(step)} aria-label={`${label ?? ''} больше`}>+</button>
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>
}

export function Seg<T extends string>({ options, value, onChange, compact }: { options: { value: T; label: string; hint?: string }[]; value: T | null; onChange: (v: T) => void; compact?: boolean }) {
  return (
    <div className={`seg ${compact ? 'compact' : ''}`}>
      {options.map((o) => (
        <button type="button" key={o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          <b>{o.label}</b>
          {o.hint && <small>{o.hint}</small>}
        </button>
      ))}
    </div>
  )
}

export const RATING = {
  good: { label: 'Хорошо', icon: <IconCheck size={18} />, cls: 'good' },
  ok: { label: 'Норм', icon: <IconFlat size={18} />, cls: 'ok' },
  bad: { label: 'Плохо', icon: <IconDown size={18} />, cls: 'bad' },
} as const

/** Простой график-линия */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const w = 120
  const h = 32
  const min = Math.min(...values)
  const max = Math.max(...values)
  const k = max - min || 1
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / k) * (h - 4) - 2}`).join(' ')
  return (
    <svg width={w} height={h} className="spark" viewBox={`0 0 ${w} ${h}`}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}
