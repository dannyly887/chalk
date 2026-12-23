<script setup lang="ts">
import { computed, ref } from 'vue'
import { unit } from '../store'
import { load } from '../lib/format'
import { stackLoad, toPlain, usesStack } from '../lib/stack'
import { dumbbells } from '../lib/stats'
import type { Loader } from '../lib/units'
import type { Exercise, Load, SetEntry, StackSetup, StackSpec, StackUse } from '../types'
import PinControls from './PinControls.vue'
import Stepper from './Stepper.vue'

const props = defineProps<{
  entry: SetEntry
  exercise?: Exercise
  /** The gym's weight stacks, if it has any. */
  spec: StackSpec | null
  loads: Loader
  askRir: boolean
}>()
const emit = defineEmits<{
  load: [Load]
  /** Enter by plate number with this setup, or null to type the weight in. */
  mode: [StackSetup | null]
  /** Pulley or handles changed. */
  setup: [StackSetup]
  reps: [number]
  rir: [number | null]
}>()

const stack = computed(() => (usesStack(props.exercise) ? props.spec : null))
const pin = computed(() => (stack.value ? props.entry.stack : null))
const weight = computed({
  get: () => toPlain(props.entry, unit.value).weight,
  set: (n) => emit('load', { weight: n, unit: unit.value, stack: null }),
})
const plates = computed({ get: () => pin.value?.plates ?? 1, set: (n) => setPin({ plates: n }) })
const weightLabel = computed(() => (dumbbells(props.exercise, props.entry.side) === 2 ? `${unit.value} each` : unit.value))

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

const weightBox = ref<InstanceType<typeof Stepper>>()
defineExpose({ focusWeight: () => weightBox.value?.focus() })
</script>
<template>
  <PinControls
    v-if="stack"
    :pin="pin"
    :spec="stack"
    :smith="exercise?.equipment === 'smith'"
    @mode="byPlate"
    @change="setPin"
  />
  <div class="pair">
    <Stepper
      v-if="pin && stack"
      v-model="plates"
      :label="`= ${load(entry, unit, exercise)} ${unit}`"
      name="Plate number"
      whole
      :min="1"
      :max="stack.plates"
    />
    <Stepper
      v-else
      ref="weightBox"
      v-model="weight"
      :label="weightLabel"
      name="Weight"
      :loads="loads"
      :show="weight === 0 && exercise?.equipment === 'bodyweight' ? 'BW' : undefined"
    />
    <Stepper
      :model-value="entry.reps"
      label="reps"
      name="Reps"
      whole
      :min="1"
      :max="200"
      @update:model-value="emit('reps', $event)"
    />
  </div>
  <div
    v-if="askRir"
    class="rir"
    role="group"
    aria-label="Reps in reserve"
  >
    <span>RIR</span>
    <button
      v-for="n in [0, 1, 2, 3, 4]"
      :key="n"
      :aria-pressed="entry.rir === n"
      @click="emit('rir', entry.rir === n ? null : n)"
    >
      {{ n }}{{ n === 4 ? '+' : '' }}
    </button>
  </div>
</template>
<style scoped>
.rir { display: grid; grid-template-columns: auto repeat(5, 1fr); gap: 6px; align-items: center; }
.rir span { font-weight: 600; font-size: 14px; color: var(--muted); padding: 0 4px; }
.rir button { min-height: 44px; border-radius: 10px; background: var(--sunk); font-weight: 600; }
.rir button[aria-pressed='true'] { background: var(--ink); color: var(--on-ink, var(--bg)); }
</style>
