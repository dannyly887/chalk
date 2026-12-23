<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { stackLoad, usesStack } from '../lib/stack'
import type { Exercise, Load, SetEntry, StackSetup, StackSpec, StackUse } from '../types'
import PinControls from './PinControls.vue'

const props = defineProps<{
  entry: SetEntry | null
  exercise?: Exercise
  /** The gym's weight stacks, if it has any. */
  spec: StackSpec | null
}>()
const emit = defineEmits<{
  load: [Load]
  /** Enter by plate number with this setup, or null to type the weight in. */
  mode: [StackSetup | null]
  /** Pulley or handles changed. */
  setup: [StackSetup]
}>()

const stack = computed(() => (props.entry && usesStack(props.exercise) ? props.spec : null))
const pin = computed(() => (stack.value ? props.entry?.stack ?? null : null))
function setPin(part: Partial<StackUse>) {
  if (!pin.value || !stack.value) return
  const next = { ...pin.value, ...part }
  emit('load', stackLoad(next, stack.value))
  if (part.ratio || part.handles) emit('setup', { ratio: next.ratio, handles: next.handles })
}
// Switching to plain weight and back keeps the pulley setup.
let kept: (StackSetup & { exerciseId?: string }) | null = null
function byPlate(on: boolean) {
  if (on === !!pin.value) return
  const id = props.exercise?.id
  if (!on) {
    if (pin.value) kept = { ratio: pin.value.ratio, handles: pin.value.handles, exerciseId: id }
    return emit('mode', null)
  }
  const old = kept?.exerciseId === id ? kept : null
  emit('mode', { ratio: old?.ratio ?? 2, handles: old?.handles ?? (props.exercise?.equipment === 'smith' ? 2 : 1) })
}

/** Pulley and handles rarely change, so their controls stay folded until asked for. */
const open = ref(false)
watch(() => props.exercise?.id, () => { open.value = false })
const setup = computed(() => {
  const p = pin.value
  if (!p) return 'By weight'
  const handles = props.exercise?.equipment === 'smith' ? '' : p.handles === 1 ? ', 1 handle' : ', both'
  return `${p.ratio}:1${handles}${p.addon ? ', add-on' : ''}`
})

</script>
<template>
  <div class="tools">
    <slot />
    <button
      v-if="stack"
      class="btn line"
      :aria-expanded="open"
      :aria-label="`Setup: ${setup}. Change`"
      @click="open = !open"
    >
      {{ setup }}
    </button>
  </div>
  <PinControls
    v-if="stack && open"
    :pin="pin"
    :spec="stack"
    :smith="exercise?.equipment === 'smith'"
    @mode="byPlate"
    @change="setPin"
  />
</template>
<style scoped>
.tools { display: flex; gap: var(--s2); }
.tools:empty { display: none; }
.tools :deep(.btn) { flex: 1 1 auto; padding: 0 var(--s2); font-size: var(--t2); gap: var(--s1); }
.tools :deep(.icon) { width: 18px; height: 18px; }
</style>
