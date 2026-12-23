<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useHold } from '../hold'
import { unit } from '../store'
import { stackLoad, toPlain } from '../lib/stack'
import { stepTo, type Loader } from '../lib/units'
import type { Load, SetEntry, StackSpec } from '../types'
import Icon from './Icon.vue'
import type { Field } from './SetFields.vue'

const props = defineProps<{ entry: SetEntry; spec: StackSpec | null; loads: Loader }>()
const field = defineModel<Field>('field', { required: true })
/** What has been typed since the field was picked. The first digit replaces the old number. */
const draft = defineModel<string | null>('draft', { required: true })
const emit = defineEmits<{ load: [Load]; reps: [number] }>()

const pin = computed(() => (props.spec ? props.entry.stack : null))
const now = computed(() => {
  if (field.value === 'reps') return { name: 'Reps', value: props.entry.reps, max: 200, whole: true }
  if (pin.value && props.spec) return { name: 'Plate number', value: pin.value.plates, max: props.spec.plates, whole: true }
  return { name: 'Weight', value: toPlain(props.entry, unit.value).weight, max: 9999, whole: false }
})
watch([() => props.entry, field, () => !pin.value, unit], () => { draft.value = null })

function set(n: number) {
  if (field.value === 'reps') emit('reps', n)
  else if (pin.value && props.spec) emit('load', stackLoad({ ...pin.value, plates: n }, props.spec))
  else emit('load', { weight: n, unit: unit.value, stack: null })
}
function type(key: string) {
  const { whole, max } = now.value
  const next = `${draft.value ?? ''}${key}`.replace(/^0+(?=\d)/, '').replace(/^\./, '0.')
  // Reps and plates start at 1, so a leading 0 does nothing.
  if (!(whole ? /^[1-9]\d*$/ : /^\d+(\.\d{0,2})?$/).test(next) || Number(next) > max) return
  draft.value = next
  set(Number(next))
}
/** Emptying the box leaves the number as it was until a new one is typed. */
function erase() {
  const next = (draft.value ?? String(now.value.value)).slice(0, -1)
  draft.value = next
  if (Number(next)) set(Number(next))
}
const { press, release, tap } = useHold((dir) => {
  draft.value = null
  const { value, whole, max } = now.value
  const next = whole ? Math.max(1, stepTo(value, 1, dir)) : props.loads[dir > 0 ? 'up' : 'down'](value)
  set(Math.min(max, next))
})

// A real keyboard types into the pad too, unless a sheet is open over it.
const pad = ref<HTMLElement>()
function onKey(ev: KeyboardEvent) {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return
  if (document.querySelector('dialog[open]') && !pad.value?.closest('dialog')) return
  if (/^[\d.]$/.test(ev.key)) type(ev.key)
  else if (ev.key === 'Backspace') erase()
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>
<template>
  <div
    ref="pad"
    class="pad num"
    role="group"
    :aria-label="`Number pad for ${now.name.toLowerCase()}`"
  >
    <template v-for="(row, n) in ['123', '456', '789']" :key="row">
      <button v-for="k in row" :key="k" @click="type(k)">{{ k }}</button>
      <button v-if="n === 0" aria-label="Delete a digit" @click="erase"><Icon name="erase" /></button>
      <button
        v-else
        :aria-label="`${n === 1 ? 'Less' : 'More'} ${now.name}`"
        @pointerdown="press(n === 1 ? -1 : 1)"
        @pointerup="release"
        @pointerleave="release"
        @pointercancel="release"
        @contextmenu.prevent
        @click="tap(n === 1 ? -1 : 1)"
      >
        <Icon :name="n === 1 ? 'minus' : 'plus'" />
      </button>
    </template>
    <button :disabled="now.whole" aria-label="Decimal point" @click="type('.')">.</button>
    <button @click="type('0')">0</button>
    <div class="act"><slot /></div>
  </div>
</template>
<style scoped>
.pad { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--s1); }
.pad > button {
  min-height: var(--tap); display: grid; place-items: center; border-radius: var(--r); background: var(--raised);
  font-size: var(--t5); font-weight: 500;
}
.pad > button:active { background: var(--press); }
.act { grid-column: span 2; display: flex; gap: var(--s1); }
.act :deep(.btn) { flex: 1; padding: 0 var(--s1); }
@media (hover: hover) { .pad > button:not(:disabled):hover { background: var(--press); } }
</style>
