import { useState } from 'react'
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth'
import { auth } from '../firebase'
import { Card } from '../ui'

function authError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/invalid-credential': 'Неверная почта или пароль',
    'auth/wrong-password': 'Неверный пароль',
    'auth/user-not-found': 'Такого аккаунта нет — создай новый',
    'auth/invalid-email': 'Почта написана с ошибкой',
    'auth/email-already-in-use': 'Аккаунт с этой почтой уже есть — просто войди',
    'auth/weak-password': 'Пароль слишком короткий — минимум 6 символов',
    'auth/network-request-failed': 'Нет интернета. Первый вход нужен с интернетом',
    'auth/too-many-requests': 'Слишком много попыток, подожди пару минут',
    'auth/operation-not-allowed': 'Вход по почте не включён в Firebase (Authentication → Sign-in method)',
    'auth/configuration-not-found': 'Authentication не настроен в проекте Firebase',
  }
  return map[code] ?? (e as Error)?.message ?? 'Ошибка входа'
}

export function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setInfo('')
    setBusy(true)
    try {
      if (mode === 'in') await signInWithEmailAndPassword(auth, email.trim(), pass)
      else await createUserWithEmailAndPassword(auth, email.trim(), pass)
    } catch (e2) {
      setErr(authError(e2))
    } finally {
      setBusy(false)
    }
  }

  async function reset() {
    setErr('')
    if (!email.trim()) return setErr('Впиши почту, и я отправлю ссылку для нового пароля')
    try {
      await sendPasswordResetEmail(auth, email.trim())
      setInfo('Письмо со ссылкой отправлено. Проверь и папку «Спам».')
    } catch (e2) {
      setErr(authError(e2))
    }
  }

  return (
    <div className="screen">
      <header className="hero">
        <h1>Lovers Gym</h1>
        <p>Войди один раз — дальше приложение будет помнить тебя. Тренировки хранятся на телефоне и копируются в облако.</p>
      </header>
      <Card>
        <div className="seg">
          <button type="button" className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}><b>Вход</b></button>
          <button type="button" className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}><b>Новый аккаунт</b></button>
        </div>
        <form className="login-form" onSubmit={submit}>
          <label className="field">
            Почта
            <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            Пароль {mode === 'up' && <span>(минимум 6 символов)</span>}
            <input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pass} onChange={(e) => setPass(e.target.value)} required minLength={6} />
          </label>
          {err && <p className="warn">{err}</p>}
          {info && <p className="good small">{info}</p>}
          <button className="primary big" disabled={busy}>{busy ? '…' : mode === 'in' ? 'Войти' : 'Создать аккаунт'}</button>
        </form>
        {mode === 'in' && <button className="link" onClick={reset}>Забыл пароль</button>}
      </Card>
    </div>
  )
}
