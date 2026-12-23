<script setup lang="ts">
import { computed, ref } from 'vue'
import { unit } from '../store'
import { stackLoad, usesStack } from '../lib/stack'
import type { Exercise, Load, SetEntry, StackSetup, StackSpec, StackUse } from '../types'

/** Plain weight or plate number, and how the cable is set up. Always in view for lifts that use a stack. */
const props = defineProps<{
  entry: SetEntry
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

const stack = computed(() => (usesStack(props.exercise) ? props.spec : null))
const smith = computed(() => props.exercise?.equipment === 'smith')
const pin = computed(() => (stack.value ? props.entry.stack : null))
// Switching to plain weight and back keeps the pulley setup.
const kept = ref<(StackSetup & { exerciseId?: string }) | null>(null)
const shown = computed<StackSetup>(() => {
  if (pin.value) return pin.value
  return kept.value?.exerciseId === props.exercise?.id && kept.value ? kept.value : { ratio: 2, handles: smith.value ? 2 : 1 }
})

function plain() {
  if (!pin.value) return
  kept.value = { ratio: pin.value.ratio, handles: pin.value.handles, exerciseId: props.exercise?.id }
  emit('mode', null)
}
/** From a plain weight, any of these goes straight to plates, set up that way. */
function plates(part: Partial<StackSetup> = {}) {
  if (!pin.value) return emit('mode', { ratio: shown.value.ratio, handles: shown.value.handles, ...part })
  if (part.ratio || part.handles) change(part)
}
function change(part: Partial<StackUse>) {
  if (!pin.value || !stack.value) return
  const next = { ...pin.value, ...part }
  emit('load', stackLoad(next, stack.value))
  if (part.ratio || part.handles) emit('setup', { ratio: next.ratio, handles: next.handles })
}
function handles() {
  if (pin.value) change({ handles: pin.value.handles === 1 ? 2 : 1 })
  else plates()
}
function addon() {
  const on = !pin.value?.addon
  plates()
  change({ addon: on })
}
</script>
<template>
  <div
    v-if="stack"
    class="rig"
    role="group"
    aria-label="How the weight is set"
  >
    <span class="segments">
      <button :aria-pressed="!pin" @click="plain">{{ unit }}</button>
      <button :aria-pressed="!!pin" @click="plates()">Plate #</button>
    </span>
    <span class="segments">
      <button
        v-for="r in ([2, 1] as const)"
        :key="r"
        :aria-pressed="pin?.ratio === r"
        @click="plates({ ratio: r })"
      >
        {{ r }}:1
      </button>
    </span>
    <button
      v-if="!smith"
      class="flip"
      :aria-label="`${shown.handles === 1 ? 'One handle' : 'Both handles'}. Tap to ${pin ? 'change' : 'use plates'}`"
      @click="handles"
    >
      {{ shown.handles === 1 ? '1 handle' : 'Both' }}
    </button>
    <button
      v-if="stack.addon"
      class="flip"
      role="checkbox"
      :aria-checked="!!pin?.addon"
      aria-label="Add-on weight"
      @click="addon"
    >
      Add-on
    </button>
  </div>
</template>
<style scoped>
.rig { display: flex; gap: var(--s2); }
.rig .segments button { flex: auto; }
.rig button { font-size: var(--t2); min-width: 44px; padding: 0 6px; white-space: nowrap; }
.flip { flex: 1; min-height: var(--tap); border-radius: var(--r); background: var(--raised); font-weight: 600; }
.flip[aria-checked='true'] { background: var(--ink); color: var(--bg); }
@media (max-width: 350px) { .rig { gap: var(--s1); } .rig button { padding: 0 3px; font-size: var(--t1); } }
</style>
