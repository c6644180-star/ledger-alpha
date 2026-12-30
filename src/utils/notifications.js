/**
 * Local browser / PWA notification helpers (zero push server, zero external services).
 * Uses ServiceWorkerRegistration.showNotification() so notifications work reliably
 * on Android Chrome as well as desktop browsers.
 */

let audioCtx = null
let swRegPromise = null

export function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  return Notification.permission
}

export function isServiceWorkerSupported() {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator
}

export async function registerServiceWorker() {
  if (!isServiceWorkerSupported()) return null
  if (!swRegPromise) {
    swRegPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        navigator.serviceWorker.ready.catch(() => {})
        return reg
      })
      .catch(() => {
        swRegPromise = null
        return null
      })
  }
  return swRegPromise
}

export async function getActiveSwRegistration() {
  if (!isServiceWorkerSupported()) return null
  try {
    const existing = await navigator.serviceWorker.getRegistration('/')
    if (existing) return existing
    return await registerServiceWorker()
  } catch {
    return null
  }
}

/**
 * Must ONLY be called in direct response to a user tapping "Enable alerts".
 */
export async function requestNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  unlockAlertAudio()
  await registerServiceWorker()
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission || 'denied'
  }
}

export function unlockAlertAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    if (!audioCtx) audioCtx = new Ctx()
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
  } catch {
    // AudioContext may be unavailable in restricted webviews
  }
}

/**
 * Subtle, calm two-note chime via Web Audio API.
 * Ascending for bullish crossover, descending for bearish crossover.
 */
export function playAlertChime(direction = 'bullish') {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    if (!audioCtx) audioCtx = new Ctx()
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }

    const now = audioCtx.currentTime
    const notes = direction === 'bearish' ? [659.25, 493.88] : [523.25, 783.99]

    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator()
      const gain = audioCtx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.12)

      gain.gain.setValueAtTime(0.0001, now + idx * 0.12)
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.12 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.28)

      osc.connect(gain)
      gain.connect(audioCtx.destination)
      osc.start(now + idx * 0.12)
      osc.stop(now + idx * 0.12 + 0.3)
    })
  } catch {
    // Non-fatal if browser blocks autoplay audio
  }
}

/**
 * Displays a local browser/PWA notification via Service Worker (for Android Chrome support)
 * with graceful fallback to window Notification on desktop.
 */
export async function showLocalNotification({
  title,
  body,
  tag,
  url = '/#alerts',
  direction = 'bullish',
  sound = true,
  symbol = '',
  timeframe = '1D',
}) {
  if (sound) {
    playAlertChime(direction)
  }

  if (getNotificationPermission() !== 'granted') {
    return { shown: false, reason: 'Permission not granted' }
  }

  const options = {
    body,
    tag,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    renotify: false,
    silent: false,
    vibrate: direction === 'bearish' ? [180, 70, 180] : [120, 60, 120],
    data: { url, symbol, timeframe, direction },
  }

  try {
    const reg = await getActiveSwRegistration()
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, options)
      return { shown: true, via: 'service-worker' }
    }
  } catch {
    // Fall through to window Notification API if available
  }

  try {
    new Notification(title, options)
    return { shown: true, via: 'window' }
  } catch (err) {
    return { shown: false, reason: err?.message || 'Unable to display notification' }
  }
}
