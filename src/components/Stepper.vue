<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { fmt, stepTo, type Loader } from '../lib/units'
import Icon from './Icon.vue'

const props = withDefaults(defineProps<{ label: string; step?: number; min?: number; max?: number; whole?: boolean; name?: string; show?: string; loads?: Loader }>(), { step: 1, min: 0, max: 9999 })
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
    :class="{ whole }"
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
