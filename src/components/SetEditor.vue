<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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

/** Pulley and handles rarely change, so their controls stay folded until asked for. */
const open = ref(false)
watch(() => props.exercise?.id, () => { open.value = false })
const setup = computed(() => {
  const p = pin.value
  if (!p) return 'Change'
  const handles = props.exercise?.equipment === 'smith' ? '' : p.handles === 1 ? ', 1 handle' : ', both'
  return `${p.ratio}:1${handles}${p.addon ? ', add-on' : ''}`
})

const weightBox = ref<InstanceType<typeof Stepper>>()
defineExpose({ focusWeight: () => weightBox.value?.focus() })
</script>
<template>
  <PinControls
    v-if="stack && open"
    :pin="pin"
    :spec="stack"
    :smith="exercise?.equipment === 'smith'"
    @mode="byPlate"
    @change="setPin"
  />
  <Stepper
    v-if="pin && stack"
    v-model="plates"
    :label="`= ${load(entry, unit, exercise)} ${unit}`"
    name="Plate number"
    whole
    :min="1"
    :max="stack.plates"
  >
    <button
      class="setup"
      :aria-expanded="open"
      :aria-label="`${load(entry, unit, exercise)} ${unit}. Setup: ${setup}. Change`"
      @click="open = !open"
    >
      = {{ load(entry, unit, exercise) }} {{ unit }}<span>{{ setup }}</span>
    </button>
  </Stepper>
  <Stepper
    v-else
    ref="weightBox"
    v-model="weight"
    :label="weightLabel"
    name="Weight"
    :loads="loads"
    :show="weight === 0 && exercise?.equipment === 'bodyweight' ? 'BW' : undefined"
  >
    <button
      v-if="stack"
      class="setup"
      :aria-expanded="open"
      aria-label="Change how the weight is set"
      @click="open = !open"
    >
      {{ weightLabel }}<span>{{ setup }}</span>
    </button>
  </Stepper>
  <Stepper
    :model-value="entry.reps"
    label="reps"
    name="Reps"
    whole
    :min="1"
    :max="200"
    @update:model-value="emit('reps', $event)"
  />
  <div v-if="askRir" class="rir">
    <span>RIR</span>
    <div class="segments" role="group" aria-label="Reps in reserve">
      <button
        v-for="n in [0, 1, 2, 3, 4]"
        :key="n"
        :aria-pressed="entry.rir === n"
        @click="emit('rir', entry.rir === n ? null : n)"
      >
        {{ n }}{{ n === 4 ? '+' : '' }}
      </button>
    </div>
  </div>
</template>
<style scoped>
.setup {
  flex: 1; min-width: 0; min-height: var(--tap); padding-left: var(--s1); text-align: left;
  font-size: var(--t2); font-weight: 500; line-height: 1.15;
}
.setup span { display: block; font-size: var(--t1); color: var(--muted); text-decoration: underline; text-underline-offset: 2px; }
.rir { display: flex; align-items: center; gap: var(--s3); }
.rir > span { font-weight: 600; color: var(--muted); }
.rir .segments { flex: 1; }
</style>
