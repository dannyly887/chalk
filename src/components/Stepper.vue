<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { fmt, stepTo, type Loader } from '../lib/units'
import Icon from './Icon.vue'

const props = withDefaults(defineProps<{
  label: string
  /** Read out instead of the label. */
  name?: string
  step?: number
  min?: number
  max?: number
  whole?: boolean
  /** Shown instead of the number. */
  show?: string
  /** Steps through real dumbbell or plate weights instead of by `step`. */
  loads?: Loader
}>(), { step: 1, min: 0, max: 9999 })
const model = defineModel<number>({ required: true })

const set = (n: number) => { model.value = Math.min(props.max, Math.max(props.min, props.whole ? Math.round(n) : n)) }
const bump = (dir: 1 | -1) =>
  set(props.loads ? props.loads[dir > 0 ? 'up' : 'down'](model.value) : stepTo(model.value, props.step, dir))

// Hold to repeat.
let wait = 0
let repeat = 0
let held = false
function press(dir: 1 | -1) {
  release()
  held = false
  wait = window.setTimeout(() => {
    held = true
    repeat = window.setInterval(() => bump(dir), 90)
  }, 420)
}
function release() { window.clearTimeout(wait); window.clearInterval(repeat) }
function tap(dir: 1 | -1) { if (held) held = false; else bump(dir) }
onBeforeUnmount(release)

const input = ref<HTMLInputElement>()
defineExpose({ focus: () => input.value?.focus() })

function typed(ev: Event) {
  const input = ev.target as HTMLInputElement
  const n = Number(input.value.trim().replace(',', '.'))
  if (input.value.trim() && Number.isFinite(n)) set(n)
  input.value = props.show ?? fmt(model.value).replace(/,/g, '')
}
</script>
<template>
  <div
    class="stepper"
    role="group"
    :aria-label="name ?? label"
  >
    <label>
      <input
        ref="input"
        :value="show ?? fmt(model).replace(/,/g, '')"
        :inputmode="whole ? 'numeric' : 'decimal'"
        enterkeyhint="done"
        autocomplete="off"
        :aria-label="name ?? label"
        @focus="($event.target as HTMLInputElement).select()"
        @change="typed"
        @keydown.enter="($event.target as HTMLInputElement).blur()"
      />
      <span v-if="!$slots.default">{{ label }}</span>
    </label>
    <!-- Takes the label's place when it has to be tappable. -->
    <slot />
    <div class="stepper-btns">
      <button
        v-for="d in ([-1, 1] as const)"
        :key="d"
        type="button"
        :aria-label="`${d < 0 ? 'Less' : 'More'} ${name ?? label}`"
        @pointerdown="press(d)"
        @pointerup="release"
        @pointerleave="release"
        @pointercancel="release"
        @contextmenu.prevent
        @click="tap(d)"
      >
        <Icon :name="d < 0 ? 'minus' : 'plus'" />
      </button>
    </div>
  </div>
</template>
<style scoped>
.stepper { display: flex; align-items: center; gap: var(--s1); min-width: 0; }
label:has(span) { flex: 1; }
label { min-width: 0; display: flex; align-items: baseline; gap: var(--s2); }
input {
  width: 2.35em; min-width: 0; min-height: 52px; padding: 0; border: 0; border-radius: var(--r); background: none; text-align: right;
  font: 700 var(--t6)/1 var(--cond); font-variant-numeric: tabular-nums;
}
label span { color: var(--muted); font-size: var(--t2); font-weight: 500; }
.stepper-btns { display: flex; gap: 2px; }
.stepper-btns button { width: 64px; min-height: 52px; background: var(--raised); display: grid; place-items: center; }
.stepper-btns button:first-child { border-radius: var(--r) 0 0 var(--r); }
.stepper-btns button:last-child { border-radius: 0 var(--r) var(--r) 0; }
.stepper-btns button:active { background: var(--press); }
@media (hover: hover) { .stepper-btns button:hover { background: var(--press); } }
@media (max-width: 350px) { .stepper-btns button { width: 56px; } input { font-size: 38px; } }
@media (max-height: 640px) { input { font-size: 36px; } .stepper-btns button, input { min-height: var(--tap); } }
</style>
