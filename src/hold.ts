import { onBeforeUnmount } from 'vue'

/** A button that steps once per tap and keeps going while held. */
export function useHold(step: (dir: 1 | -1) => void) {
  let wait = 0
  let repeat = 0
  let held = false
  function release() { window.clearTimeout(wait); window.clearInterval(repeat) }
  function press(dir: 1 | -1) {
    release()
    held = false
    wait = window.setTimeout(() => {
      held = true
      repeat = window.setInterval(() => step(dir), 90)
    }, 420)
  }
  function tap(dir: 1 | -1) { if (held) held = false; else step(dir) }
  onBeforeUnmount(release)
  return { press, release, tap }
}
