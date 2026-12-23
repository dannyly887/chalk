import type { Directive } from 'vue'

const VAR = '--dock-h'
let current: HTMLElement | null = null
const watcher = new ResizeObserver(() => {
  if (current) document.documentElement.style.setProperty(VAR, `${current.offsetHeight}px`)
})

/** Marks the bar of buttons at the bottom of a screen, so messages sit above it and never cover it. */
export const vBottomBar: Directive<HTMLElement> = {
  mounted(el) {
    current = el
    watcher.observe(el)
  },
  unmounted(el) {
    watcher.unobserve(el)
    if (current !== el) return
    current = null
    document.documentElement.style.removeProperty(VAR)
  },
}
