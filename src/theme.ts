import type { Profile, ThemeId } from './types'

/*
 * Цветовые темы. Цвета задаются CSS-переменными в style.css ([data-theme=…]),
 * здесь — список для настроек, выбор темы по профилю и применение к странице.
 */

export interface ThemeInfo {
  id: ThemeId
  name: string
  dark: boolean
  /** для превью в настройках и цвета строки состояния */
  bg: string
  surface: string
  text: string
  accent: string
}

export const THEMES: ThemeInfo[] = [
  { id: 'graphite', name: 'Графит', dark: true, bg: '#121314', surface: '#26292D', text: '#F0F0F0', accent: '#FF7A1A' },
  { id: 'night', name: 'Ночь', dark: true, bg: '#0D1420', surface: '#1F2B40', text: '#EAF0F8', accent: '#2F6BF0' },
  { id: 'steel', name: 'Сталь', dark: false, bg: '#EDF0F3', surface: '#FFFFFF', text: '#121A22', accent: '#1D4ED8' },
  { id: 'warm', name: 'Тёплая', dark: false, bg: '#F7F2EC', surface: '#FFFFFF', text: '#2A211C', accent: '#C23B27' },
]

const KEY = 'lg.theme'

/** Тема по умолчанию — Тёплая (у всех, пока человек не выбрал другую) */
export function defaultTheme(_p?: Pick<Profile, 'sex'> | null): ThemeId {
  return 'warm'
}

/** Тема с учётом «как в телефоне»: светлая тема ночью меняется на Графит, тёмная днём — на Сталь */
export function resolveTheme(p?: Profile | null, systemDark = matchMedia('(prefers-color-scheme: dark)').matches): ThemeId {
  const chosen = p?.theme ?? defaultTheme(p)
  if (!p?.themeAuto) return chosen
  const info = THEMES.find((t) => t.id === chosen)!
  if (systemDark && !info.dark) return 'graphite'
  if (!systemDark && info.dark) return 'steel'
  return chosen
}

export function applyTheme(id: ThemeId) {
  const info = THEMES.find((t) => t.id === id) ?? THEMES[0]
  document.documentElement.dataset.theme = info.id
  document.documentElement.style.colorScheme = info.dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', info.bg)
  // запоминаем, чтобы при следующем запуске сразу показать нужные цвета, ещё до загрузки профиля
  localStorage.setItem(KEY, info.id)
}

/** Вызывается до первого рисования */
export function applySavedTheme() {
  const saved = localStorage.getItem(KEY) as ThemeId | null
  applyTheme(saved && THEMES.some((t) => t.id === saved) ? saved : 'warm')
}

/** «Сделал» / «Сделала»: по настройке, иначе по полу в профиле */
export function voiceOf(p?: Profile | null): 'm' | 'f' {
  return p?.voice ?? (p?.sex === 'female' ? 'f' : 'm')
}
export const g = (p: Profile | null | undefined, m: string, f: string) => (voiceOf(p) === 'f' ? f : m)
