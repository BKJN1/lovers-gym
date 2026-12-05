import { useEffect, useRef, useState } from 'react'

/*
 * Свои окна подтверждения вместо встроенных confirm()/alert() браузера.
 * Вызов: if (await ask({ title: 'Удалить?', ok: 'Удалить', danger: true })) …
 */
export interface AskOptions {
  title: string
  text?: string
  ok?: string
  cancel?: string | null // null — без кнопки отмены (просто сообщение)
  danger?: boolean
}
interface Pending extends AskOptions {
  resolve: (v: boolean) => void
}

let show: ((p: Pending) => void) | null = null

export function ask(o: AskOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (!show) return resolve(window.confirm([o.title, o.text].filter(Boolean).join('\n\n')))
    show({ ...o, resolve })
  })
}

export function tell(title: string, text?: string): Promise<boolean> {
  return ask({ title, text, ok: 'Понятно', cancel: null })
}

/** Ставится один раз в корне приложения */
export function DialogHost() {
  const [cur, setCur] = useState<Pending | null>(null)
  const okRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    show = (p) =>
      setCur((prev) => {
        prev?.resolve(false)
        return p
      })
    return () => {
      show = null
    }
  }, [])
  useEffect(() => {
    if (!cur) return
    okRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  function close(v: boolean) {
    if (!cur) return
    cur.resolve(v)
    setCur(null)
  }
  if (!cur) return null
  return (
    <div className="dlg-back" onClick={() => close(false)}>
      <div className="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()}>
        <div id="dlg-t" className="dlg-t">{cur.title}</div>
        {cur.text && <p className="dlg-x">{cur.text}</p>}
        <div className="dlg-b">
          {cur.cancel !== null && (
            <button className="ghost" onClick={() => close(false)}>
              {cur.cancel ?? 'Отмена'}
            </button>
          )}
          <button ref={okRef} className={cur.danger ? 'primary bad' : 'primary'} onClick={() => close(true)}>
            {cur.ok ?? 'Да'}
          </button>
        </div>
      </div>
    </div>
  )
}
