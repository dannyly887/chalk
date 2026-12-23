<script setup lang="ts">
import { useHold } from '../hold'
import { fmt, stepTo } from '../lib/units'
import Icon from './Icon.vue'

const props = withDefaults(defineProps<{
  label: string
  /** Read out instead of the label. */
  name?: string
  step?: number
  min?: number
  max?: number
  whole?: boolean
}>(), { step: 1, min: 0, max: 9999 })
const model = defineModel<number>({ required: true })

const set = (n: number) => { model.value = Math.min(props.max, Math.max(props.min, props.whole ? Math.round(n) : n)) }
const bump = (dir: 1 | -1) =>
  set(stepTo(model.value, props.step, dir))

const { press, release, tap } = useHold(bump)

function typed(ev: Event) {
  const input = ev.target as HTMLInputElement
  const n = Number(input.value.trim().replace(',', '.'))
  if (input.value.trim() && Number.isFinite(n)) set(n)
  input.value = fmt(model.value).replace(/,/g, '')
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
        :value="fmt(model).replace(/,/g, '')"
        :inputmode="whole ? 'numeric' : 'decimal'"
        enterkeyhint="done"
        autocomplete="off"
        :aria-label="name ?? label"
        @focus="($event.target as HTMLInputElement).select()"
        @change="typed"
        @keydown.enter="($event.target as HTMLInputElement).blur()"
      />
      <span>{{ label }}</span>
    </label>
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
label { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: var(--s2); }
input {
  width: 3em; min-width: 0; min-height: var(--tap); padding: 0; border: 0; border-radius: var(--r); background: none; text-align: right;
  font: 600 var(--t5)/1.2 var(--text); font-variant-numeric: tabular-nums;
}
label span { color: var(--muted); font-size: var(--t2); font-weight: 500; }
.stepper-btns { display: flex; gap: 2px; }
.stepper-btns button { width: 60px; min-height: var(--tap); background: var(--raised); display: grid; place-items: center; }
.stepper-btns button:first-child { border-radius: var(--r) 0 0 var(--r); }
.stepper-btns button:last-child { border-radius: 0 var(--r) var(--r) 0; }
.stepper-btns button:active { background: var(--press); }
@media (hover: hover) { .stepper-btns button:hover { background: var(--press); } }
</style>
