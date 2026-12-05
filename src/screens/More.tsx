import { ask } from '../dialog'
import { useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, localDate } from '../db'
import { getExercise } from '../exercises'
import { aiSummary, copyText, exportCSV, shareFile, type Period } from '../exporter'
import { isNative, scheduleDailyCheckin } from '../platform'
import { Card, Seg } from '../ui'
import { Onboarding } from './Onboarding'
import { signOut } from 'firebase/auth'
import { auth } from '../firebase'
import { flush, getSyncStatus, onSyncStatus, pull, wipeLocal } from '../sync'
import { PlanEditor } from './PlanEditor'
import { PlanWizard } from './PlanWizard'
import { THEMES, defaultTheme, voiceOf } from '../theme'
import { IconCheck, IconNext } from '../icons'
import type { Profile } from '../types'

const OPEN_KEY = 'lg.more.open'
const DEFAULT_OPEN = ['plan']

function readOpen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? 'null')
    return Array.isArray(v) ? v : DEFAULT_OPEN
  } catch {
    return DEFAULT_OPEN
  }
}

/** Раздел, который можно свернуть и развернуть; что открыто — запоминается */
function Fold({ id, title, hint, children }: { id: string; title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(() => readOpen().includes(id))
  const toggle = () => {
    const next = !open
    setOpen(next)
    const list = readOpen().filter((x) => x !== id)
    localStorage.setItem(OPEN_KEY, JSON.stringify(next ? [...list, id] : list))
  }
  return (
    <Card className={`fold ${open ? 'open' : ''}`}>
      <button type="button" className="fold-head" onClick={toggle} aria-expanded={open}>
        <span className="fold-t">
          <span className="label">{title}</span>
          {!open && hint && <span className="muted small">{hint}</span>}
        </span>
        <span className="chev"><IconNext size={18} /></span>
      </button>
      {open && children}
    </Card>
  )
}

function AppearanceCard({ profile }: { profile: Profile }) {
  const chosen = profile.theme ?? defaultTheme(profile)
  const save = (patch: Partial<Profile>) => db.profile.put({ ...profile, ...patch })
  return (
    <Fold id="look" title="Оформление" hint={THEMES.find((t) => t.id === chosen)?.name}>
      <div className="themes">
        {THEMES.map((t) => (
          <button key={t.id} className={`theme-btn ${chosen === t.id ? 'on' : ''}`} onClick={() => save({ theme: t.id })} aria-pressed={chosen === t.id}>
            <span className="pv" style={{ background: t.bg }}>
              <i style={{ height: 9, width: '60%', background: t.text }} />
              <i style={{ height: 20, background: t.surface }} />
              <i style={{ height: 13, background: t.accent }} />
            </span>
            <span className="nm">
              {t.name}
              {chosen === t.id && <IconCheck size={16} />}
            </span>
          </button>
        ))}
      </div>
      <label className="switch-row">
        <span>
          <b>Как в телефоне</b>
          <span className="muted small" style={{ display: 'block' }}>Днём светлая, ночью тёмная</span>
        </span>
        <input type="checkbox" checked={!!profile.themeAuto} onChange={(e) => save({ themeAuto: e.target.checked })} />
      </label>
      <div className="muted small" style={{ fontWeight: 700 }}>Текст в приложении</div>
      <Seg
        compact
        options={[
          { value: 'm', label: '«Сделал»' },
          { value: 'f', label: '«Сделала»' },
        ]}
        value={voiceOf(profile)}
        onChange={(v) => save({ voice: v })}
      />
      <p className="muted small" style={{ margin: 0 }}>У каждого аккаунта своя тема.</p>
    </Fold>
  )
}

function AccountCard({ flash }: { flash: (m: string) => void }) {
  const [st, setSt] = useState(getSyncStatus())
  useEffect(() => onSyncStatus(() => setSt(getSyncStatus())), [])
  const email = auth.currentUser?.email
  const state = st.busy ? 'Синхронизирую…' : st.pending ? `Ждут отправки: ${st.pending}${navigator.onLine ? '' : ' (нет интернета)'}` : 'Всё сохранено в облаке'
  const last = st.lastOk ? new Date(st.lastOk).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'ещё не было'
  return (
    <Fold id="account" title="Аккаунт и облако" hint={st.error ? <span className="warn">{st.error}</span> : state}>
      <div className="small">{email}</div>
      <div className="muted small">
        {state} · последняя: {last}
      </div>
      {st.error && <p className="warn">{st.error}</p>}
      <button
        className="ghost"
        onClick={async () => {
          await pull()
          await flush()
          flash(getSyncStatus().error ?? 'Синхронизировано')
        }}
      >
        Синхронизировать сейчас
      </button>
      <button
        className="ghost danger"
        onClick={async () => {
          await flush()
          const left = getSyncStatus().pending
          const yes = await ask(
            left
              ? { title: 'Выйти из аккаунта?', text: `Не отправлено в облако изменений: ${left}. Если выйти сейчас, они пропадут.`, ok: 'Всё равно выйти', danger: true }
              : { title: 'Выйти из аккаунта?', text: 'Данные останутся в облаке, с этого телефона они сотрутся.', ok: 'Выйти' },
          )
          if (!yes) return
          await signOut(auth)
          await wipeLocal()
        }}
      >
        Выйти из аккаунта
      </button>
    </Fold>
  )
}

export function More() {
  const [editing, setEditing] = useState<false | 'profile' | 'plan' | 'wizard'>(false)
  const [period, setPeriod] = useState<Period>('week')
  const [msg, setMsg] = useState('')
  const data = useLiveQuery(async () => ({ profile: await db.profile.get('me'), program: await db.program.get('active') }))

  if (!data?.profile) return null
  if (editing === 'profile') return <Onboarding initial={data.profile} onDone={() => setEditing(false)} />
  if (editing === 'wizard') return <PlanWizard profile={data.profile} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />
  if (editing === 'plan' && data.program)
    return <PlanEditor profile={data.profile} initial={data.program.days} title="Мой план" keepProgress onSaved={() => setEditing(false)} onBack={() => setEditing(false)} />

  const flash = (m: string) => {
    setMsg(m)
    setTimeout(() => setMsg(''), 3500)
  }
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)

  return (
    <div className="screen">
      <h2>Ещё</h2>
      {msg && <div className="toast">{msg}</div>}

      {data.program && (
        <Fold id="plan" title={`План · ${data.program.splitName ?? 'свой'}`} hint={`${data.program.days.length} дн. в неделю`}>
          {data.program.days.map((d) => (
            <div key={d.label} className="li">
              <b>{d.name ?? `День ${d.label}`}:</b> {d.exercises.map((p) => getExercise(p.exerciseId).name).join(', ')}
            </div>
          ))}
          <button className="primary" onClick={() => setEditing('plan')}>Редактировать план</button>
          <button className="ghost" onClick={() => setEditing('wizard')}>Подобрать план заново</button>
          {!!data.profile.unavailable?.length && (
            <p className="muted small">
              Нет в зале: {data.profile.unavailable.map((id) => getExercise(id).name).join(', ')}.{' '}
              <button className="link" onClick={() => db.profile.put({ ...data.profile!, unavailable: [] })}>Сбросить</button>
            </p>
          )}
        </Fold>
      )}

      <AccountCard flash={flash} />

      <AppearanceCard profile={data.profile} />

      <Fold id="ai" title="Данные для ИИ" hint="Сводка и CSV">
        <Seg
          options={[
            { value: 'day', label: 'День' },
            { value: 'week', label: 'Неделя' },
            { value: 'month', label: 'Месяц' },
            { value: 'all', label: 'Всё' },
          ]}
          value={period}
          onChange={setPeriod}
        />
        <button className="primary" onClick={async () => flash((await copyText(aiSummary(period))) ? 'Скопировано — вставь в Claude или ChatGPT' : 'Не удалось скопировать')}>
          Скопировать сводку для ИИ
        </button>
        <button className="ghost" onClick={async () => shareFile(`lovers-gym-${period}-${localDate()}.csv`, await exportCSV(period), 'text/csv')}>
          Выгрузить CSV (подходы)
        </button>
      </Fold>

      <Fold id="reminder" title="Напоминание про питание">
        {isNative() ? (
          <button className="ghost" onClick={async () => flash((await scheduleDailyCheckin(data.profile!.checkinHour)) ? `Каждый день в ${data.profile!.checkinHour}:00` : 'Нет разрешения на уведомления')}>
            Включить напоминание в {data.profile.checkinHour}:00
          </button>
        ) : (
          <p className="muted small">
            {isIOS
              ? 'На iPhone веб-приложение не умеет само напоминать без сервера. Поставь в «Напоминаниях» повтор каждый день в 21:00: «Отметить питание в Lovers Gym».'
              : 'Поставь будильник или напоминание на 21:00.'}
          </p>
        )}
      </Fold>

      <button className="ghost" onClick={() => setEditing('profile')}>Изменить профиль / цель</button>

      {isIOS && !isNative() && !(navigator as Navigator & { standalone?: boolean }).standalone && (
        <Card>
          <div className="label">Установить на iPhone</div>
          <p className="muted small">Safari → кнопка «Поделиться» → «На экран Домой». После этого работает без интернета.</p>
        </Card>
      )}
      <p className="muted small center">Lovers Gym v0.1 · не медицинский совет</p>
    </div>
  )
}
