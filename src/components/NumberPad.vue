<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useHold } from '../hold'
import Icon from './Icon.vue'

const props = defineProps<{
  /** What the number is, such as "Reps". */
  name: string
  value: number
  max: number
  /** Whole numbers from 1 up. */
  whole?: boolean
  /** Emptying the box means 0. Otherwise the number stays until a new one is typed. */
  zero?: boolean
  up: (n: number) => number
  down: (n: number) => number
}>()
/** What has been typed since the number was picked. The first digit replaces the old number. */
const draft = defineModel<string | null>('draft', { required: true })
const emit = defineEmits<{ set: [number] }>()

function type(key: string) {
  const next = `${draft.value ?? ''}${key}`.replace(/^0+(?=\d)/, '').replace(/^\./, '0.')
  // Reps and plates start at 1, so a leading 0 does nothing.
  if (!(props.whole ? /^[1-9]\d*$/ : /^\d+(\.\d{0,2})?$/).test(next) || Number(next) > props.max) return
  draft.value = next
  emit('set', Number(next))
}
function erase() {
  const next = (draft.value ?? String(props.value)).slice(0, -1)
  draft.value = next
  if (Number(next) || props.zero) emit('set', Number(next))
}
const { press, release, tap } = useHold((dir) => {
  draft.value = null
  const next = props[dir > 0 ? 'up' : 'down'](props.value)
  emit('set', Math.min(props.max, Math.max(props.whole && !props.zero ? 1 : 0, next)))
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
    :aria-label="`Number pad for ${name.toLowerCase()}`"
  >
    <template v-for="(row, n) in ['123', '456', '789']" :key="row">
      <button v-for="k in row" :key="k" @click="type(k)">{{ k }}</button>
      <button v-if="n === 0" aria-label="Delete a digit" @click="erase"><Icon name="erase" /></button>
      <button
        v-else
        :aria-label="`${n === 1 ? 'Less' : 'More'} ${name}`"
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
    <button :disabled="whole" aria-label="Decimal point" @click="type('.')">.</button>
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
