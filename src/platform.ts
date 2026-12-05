/**
 * Всё, что отличается между iPhone (веб) и Android (APK, Capacitor).
 * В вебе: сигнал отдыха — вибрация/звук, пока приложение открыто.
 * В APK сюда подключаются локальные уведомления (таймер отдыха и напоминание в 21:00).
 */

export interface NativeBridge {
  scheduleRestEnd(at: Date): Promise<void>
  cancelRestEnd(): Promise<void>
  scheduleDailyCheckin(hour: number): Promise<boolean>
}

let native: NativeBridge | null = null
export function registerNative(b: NativeBridge) {
  native = b
}
export const isNative = () => native != null

export async function scheduleRestEnd(at: Date) {
  await native?.scheduleRestEnd(at)
}
export async function cancelRestEnd() {
  await native?.cancelRestEnd()
}
export async function scheduleDailyCheckin(hour: number): Promise<boolean> {
  return native ? native.scheduleDailyCheckin(hour) : false
}

let audio: AudioContext | null = null
/** Разблокировать звук на iPhone — вызывать из обработчика нажатия */
export function unlockAudio() {
  try {
    audio ??= new AudioContext()
    // на iPhone после фона или звонка состояние бывает 'interrupted' — будим из любого «не работает»
    if (audio.state !== 'running') void audio.resume().catch(() => undefined)
  } catch {
    /* нет звука — не страшно */
  }
}

export function beep() {
  try {
    navigator.vibrate?.([300, 150, 300])
  } catch {
    /* iPhone не поддерживает вибрацию из браузера */
  }
  if (!audio) return
  if (audio.state !== 'running') void audio.resume().catch(() => undefined)
  const t = audio.currentTime
  for (const [i, f] of [880, 1175].entries()) {
    const o = audio.createOscillator()
    const g = audio.createGain()
    o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t + i * 0.25)
    g.gain.exponentialRampToValueAtTime(0.4, t + i * 0.25 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.25 + 0.22)
    o.connect(g).connect(audio.destination)
    o.start(t + i * 0.25)
    o.stop(t + i * 0.25 + 0.25)
  }
}
