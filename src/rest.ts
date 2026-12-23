import { computed, ref, watch } from 'vue'
import { state } from './store'

export const now = ref(Date.now())
let ticker = 0
const busy = () => !!(state.active || state.rest)
const tick = () => { now.value = Date.now() }

/** Seconds left. Negative once rest is over. null when no timer is running. */
export const restLeft = computed(() => (state.rest ? (state.rest.endsAt - now.value) / 1000 : null))
export const restDone = computed(() => restLeft.value !== null && restLeft.value <= 0)

let audio: AudioContext | null = null
let beeps: OscillatorNode[] = []
function cancelBeeps() {
  for (const b of beeps) { try { b.stop() } catch { /* already finished */ } }
  beeps = []
}
/** Hands the beeps to the audio clock now, so a slowed-down background tab can't delay them. */
function scheduleBeeps() {
  cancelBeeps()
  if (!state.settings.sound || !state.rest) return
  const wait = (state.rest.endsAt - Date.now()) / 1000
  if (wait <= 0) return
  try {
    audio ??= new AudioContext()
    void audio.resume()
    for (const [i, hz] of [660, 660, 990].entries()) {
      const at = audio.currentTime + wait + i * 0.22
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      osc.frequency.value = hz
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(0.5, at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + (i === 2 ? 0.5 : 0.18))
      osc.connect(gain).connect(audio.destination)
      osc.start(at)
      osc.stop(at + 0.6)
      beeps.push(osc)
    }
  } catch { /* no audio on this device: the countdown and vibration still work */ }
}

export function startRest(sec: number) {
  tick()
  state.rest = sec > 0 ? { endsAt: Date.now() + sec * 1000, total: sec } : null
  scheduleBeeps()
}
export function adjustRest(sec: number) {
  if (!state.rest) return
  tick()
  const left = Math.max(0, state.rest.endsAt - Date.now()) + sec * 1000
  if (left <= 0) return stopRest()
  state.rest = { endsAt: Date.now() + left, total: Math.max(state.rest.total, left / 1000) }
  scheduleBeeps()
}
export function stopRest() {
  state.rest = null
  cancelBeeps()
}

let lock: WakeLockSentinel | null = null
async function syncLock() {
  const want = !!state.active && state.settings.keepAwake && document.visibilityState === 'visible'
  try {
    if (want && !lock) {
      lock = await navigator.wakeLock.request('screen')
      lock.addEventListener('release', () => { lock = null })
    } else if (!want && lock) await lock.release()
  } catch { lock = null /* unsupported, or refused on low battery */ }
}

export function initTimers() {
  watch(busy, (on) => {
    window.clearInterval(ticker)
    if (on) { tick(); ticker = window.setInterval(tick, 250) }
  }, { immediate: true })
  watch(restDone, (done) => {
    if (!done || !state.rest) return
    const late = (Date.now() - state.rest.endsAt) / 1000
    // Opened long after the rest ended: the timer is old news.
    if (late > 600) return stopRest()
    if (late < 3 && state.settings.vibrate) navigator.vibrate?.([200, 100, 200, 100, 400])
  }, { immediate: true })
  watch(() => state.settings.sound, (on) => (on ? scheduleBeeps() : cancelBeeps()))
  watch([() => !!state.active, () => state.settings.keepAwake], syncLock, { immediate: true })
  // The audio clock can stop while the phone is locked, so the beeps are set again on return.
  document.addEventListener('visibilitychange', () => {
    tick()
    void syncLock()
    if (document.visibilityState === 'visible') scheduleBeeps()
  })
  // After a reload, browsers allow sound only once the screen has been touched.
  scheduleBeeps()
  document.addEventListener('pointerdown', () => { if (audio?.state !== 'running') scheduleBeeps() })
}
