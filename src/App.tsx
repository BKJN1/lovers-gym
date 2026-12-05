import { ask } from './dialog'
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, requestPersistence } from './db'
import { Onboarding } from './screens/Onboarding'
import { Today } from './screens/Today'
import { Workout } from './screens/Workout'
import { Summary } from './screens/Summary'
import { Nutrition } from './screens/Nutrition'
import { History } from './screens/History'
import { More } from './screens/More'
import { PlanWizard } from './screens/PlanWizard'
import { Login } from './screens/Login'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { auth } from './firebase'
import { getSyncStatus, hasPulledOnce, onSignedIn, onSyncStatus } from './sync'
import { applyTheme, resolveTheme } from './theme'
import { IconChart, IconDumbbell, IconFood, IconUser } from './icons'

type Tab = 'today' | 'nutrition' | 'history' | 'more'

export default function App() {
  const [tab, setTab] = useState<Tab>('today')
  const [summaryId, setSummaryId] = useState<string | null>(null)
  const data = useLiveQuery(async () => {
    const profile = await db.profile.get('me')
    const hasProgram = !!(await db.program.get('active'))
    const active = (await db.workouts.toArray()).find((w) => !w.endedAt)
    return { profile, hasProgram, activeId: active?.id ?? null }
  })
  // undefined — ещё проверяем вход (берётся с телефона, интернет не нужен)
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [restoring, setRestoring] = useState(false)
  const [startFresh, setStartFresh] = useState(false)
  const [sync, setSync] = useState(getSyncStatus())
  useEffect(() => onSyncStatus(() => setSync(getSyncStatus())), [])
  useEffect(() => {
    void requestPersistence()
    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      if (u) {
        setRestoring(true)
        // ждём данные из облака, но не дольше 8 с — дальше работаем с тем, что на телефоне
        void Promise.race([onSignedIn(u.uid), new Promise((r) => setTimeout(r, 8000))]).finally(() => setRestoring(false))
      }
    })
  }, [])

  const profile = data?.profile
  useEffect(() => {
    if (!data) return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => applyTheme(resolveTheme(profile, mq.matches))
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [data, profile?.theme, profile?.themeAuto, profile?.sex]) // eslint-disable-line react-hooks/exhaustive-deps

  if (user === undefined || !data) return <div className="screen center muted">Загрузка…</div>
  if (!user) return <Login />
  // Данных на телефоне нет, а из облака их ещё ни разу не удалось забрать: анкету не показываем —
  // если заполнить её сейчас, новый профиль и план затрут то, что уже лежит в облаке
  if ((!data.profile || !data.hasProgram) && !hasPulledOnce() && !startFresh)
    return (
      <div className="screen">
        <h2>{sync.busy || restoring ? 'Загружаю твои данные из облака…' : 'Не получилось загрузить данные'}</h2>
        <p className="muted">
          {sync.busy || restoring ? 'Нужен интернет. Это один раз на новом телефоне.' : `${sync.error ?? 'Нет связи с облаком'}. Если ты уже пользовался приложением, профиль и план лежат в облаке — попробуй ещё раз, когда будет интернет.`}
        </p>
        <button
          className="primary big"
          disabled={sync.busy || restoring}
          onClick={async () => {
            setRestoring(true)
            try {
              await onSignedIn(user.uid)
            } finally {
              setRestoring(false)
            }
          }}
        >
          Попробовать ещё раз
        </button>
        <button
          className="ghost"
          onClick={() => {
            void ask({ title: 'Начать с нуля?', text: 'Если в облаке уже есть твой план и история, они будут заменены новыми.', ok: 'Начать с нуля', danger: true }).then((y) => y && setStartFresh(true))
          }}
        >
          Я здесь впервые — начать с нуля
        </button>
      </div>
    )
  if (!data.profile) return <Onboarding />
  if (!data.hasProgram) return <PlanWizard profile={data.profile} onDone={() => setTab('today')} />

  let body
  if (data.activeId) {
    body = <Workout id={data.activeId} onFinished={(id) => setSummaryId(id)} onCancel={() => setTab('today')} />
  } else if (summaryId) {
    body = <Summary id={summaryId} onClose={() => setSummaryId(null)} />
  } else {
    body = (
      <>
        {tab === 'today' && <Today onStart={() => undefined} />}
        {tab === 'nutrition' && <Nutrition />}
        {tab === 'history' && <History onOpen={(id) => setSummaryId(id)} />}
        {tab === 'more' && <More />}
      </>
    )
  }

  const showNav = !data.activeId && !summaryId
  return (
    <div className="app">
      <main>{body}</main>
      {showNav && (
        <nav className="tabs">
          {(
            [
              ['today', <IconDumbbell />, 'Зал'],
              ['nutrition', <IconFood />, 'Питание'],
              ['history', <IconChart />, 'История'],
              ['more', <IconUser />, 'Ещё'],
            ] as const
          ).map(([k, icon, label]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} aria-label={label} aria-current={tab === k ? 'page' : undefined}>
              {icon}
              <span className="t">{label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
