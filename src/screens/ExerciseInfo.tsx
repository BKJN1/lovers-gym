import { IconInfo, IconX } from '../icons'
import { useEffect, useMemo, useState } from 'react'
import { EQUIPMENT_LABEL, EXERCISES, getExercise, GROUP_LABEL, imageUrls, tiktokUrl, usable } from '../exercises'
import type { Exercise, MuscleGroup, Profile } from '../types'

export function Modal({ onClose, children, title }: { onClose: () => void; children: React.ReactNode; title?: string }) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon" onClick={onClose} aria-label="Закрыть"><IconX size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

/** Две фазы движения по очереди — как GIF */
export function ExerciseAnim({ ex, small }: { ex: Exercise; small?: boolean }) {
  const urls = imageUrls(ex)
  const [i, setI] = useState(0)
  useEffect(() => {
    if (urls.length < 2) return
    const t = setInterval(() => setI((x) => (x + 1) % urls.length), 900)
    return () => clearInterval(t)
  }, [urls.length])
  if (!urls.length) return null
  return (
    <div className={`anim ${small ? 'small' : ''}`}>
      {urls.map((u, k) => (
        <img key={u} src={u} alt="" className={k === i ? 'on' : ''} loading="lazy" />
      ))}
    </div>
  )
}

export function ExerciseInfo({ id, onClose }: { id: string; onClose: () => void }) {
  const ex = getExercise(id)
  return (
    <Modal onClose={onClose} title={ex.name}>
      <ExerciseAnim ex={ex} />
      <div className="muted small">
        {GROUP_LABEL[ex.group]} · {EQUIPMENT_LABEL[ex.equipment]}
      </div>
      <div className="label">Как делать</div>
      <ol className="cues">
        {ex.cues.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      {ex.mistakes.length > 0 && (
        <>
          <div className="label">Частые ошибки</div>
          <ul className="cues bad-list">
            {ex.mistakes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </>
      )}
      <a className="tiktok" href={tiktokUrl(ex)} target="_blank" rel="noreferrer">
        ▶ Смотреть технику в TikTok
      </a>
      <p className="muted small">Видео откроется в TikTok — нужен интернет.</p>
    </Modal>
  )
}

/** Выбор упражнения: поиск + фильтр по мышцам */
export function ExercisePicker({ profile, exclude, onPick, onClose }: { profile: Profile; exclude: string[]; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<MuscleGroup | 'all'>('all')
  const [info, setInfo] = useState<string | null>(null)
  const list = useMemo(
    () =>
      EXERCISES.filter((e) => (group === 'all' || e.group === group) && e.name.toLowerCase().includes(q.trim().toLowerCase()) && !exclude.includes(e.id)).sort(
        (a, b) => Number(usable(b, profile.unavailable ?? [], profile.limits ?? [])) - Number(usable(a, profile.unavailable ?? [], profile.limits ?? [])),
      ),
    [q, group, exclude, profile],
  )
  if (info) return <ExerciseInfo id={info} onClose={() => setInfo(null)} />
  return (
    <Modal onClose={onClose} title="Добавить упражнение">
      <input className="search" placeholder="Поиск…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">
        {(['all', ...Object.keys(GROUP_LABEL)] as (MuscleGroup | 'all')[]).map((g) => (
          <button key={g} className={`chip-btn ${group === g ? 'on' : ''}`} onClick={() => setGroup(g)}>
            {g === 'all' ? 'Все' : GROUP_LABEL[g]}
          </button>
        ))}
      </div>
      {list.map((e) => {
        const off = !usable(e, profile.unavailable ?? [], profile.limits ?? [])
        return (
          <div key={e.id} className={`pick-row ${off ? 'off' : ''}`}>
            <button className="pick-main" onClick={() => onPick(e.id)}>
              <ExerciseAnim ex={e} small />
              <div>
                <b>{e.name}</b>
                <div className="muted small">
                  {GROUP_LABEL[e.group]} · {EQUIPMENT_LABEL[e.equipment]}
                  {(profile.unavailable ?? []).includes(e.id) ? ' · нет в зале' : off ? ' · не советую при твоих ограничениях' : ''}
                </div>
              </div>
            </button>
            <button className="icon" onClick={() => setInfo(e.id)} aria-label="Как делать"><IconInfo /></button>
          </div>
        )
      })}
    </Modal>
  )
}
