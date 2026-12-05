import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { DialogHost } from './dialog'
import { installSyncHooks } from './sync'
import '@fontsource/manrope/cyrillic-500.css'
import '@fontsource/manrope/cyrillic-600.css'
import '@fontsource/manrope/cyrillic-700.css'
import '@fontsource/manrope/cyrillic-800.css'
import '@fontsource/manrope/latin-500.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/manrope/latin-800.css'
import '@fontsource/unbounded/cyrillic-600.css'
import '@fontsource/unbounded/latin-600.css'
import './style.css'
import { applySavedTheme } from './theme'

// цвета темы — сразу, до загрузки профиля, чтобы не мигало
applySavedTheme()

// каждое изменение в базе на телефоне помечается для отправки в облако
installSyncHooks()

// Офлайн-кэш: после первого открытия приложение работает без интернета
if (!('Capacitor' in window)) registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <DialogHost />
  </StrictMode>,
)
