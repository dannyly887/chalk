<script setup lang="ts">
import { computed } from 'vue'
import { unit } from '../store'
import { load, setNote } from '../lib/format'
import type { Exercise, SetEntry } from '../types'

/** A set's weight and reps, each tapped to change it with the number pad. */
export type Field = 'weight' | 'reps'
const props = defineProps<{
  entry: SetEntry
  exercise?: Exercise
  /** Read out before each number, such as "Set 1". */
  name: string
  /** The one the number pad is changing. */
  field?: Field | null
  /** What has been typed so far. */
  draft?: string | null
}>()
const emit = defineEmits<{ pick: [Field] }>()
const pounds = computed(() => load(props.entry, unit.value, props.exercise))
const typed = (f: Field) => (props.field === f ? props.draft : null)
</script>
<template>
  <button
    class="cell num"
    :aria-pressed="field === 'weight'"
    :aria-label="`${name} weight, ${entry.stack ? `plate ${entry.stack.plates}, ` : ''}${pounds} ${unit}`"
    @click="emit('pick', 'weight')"
  >
    <template v-if="entry.stack">
      #{{ typed('weight') ?? setNote(entry).slice(1) }}<small>{{ pounds }} {{ unit }}</small>
    </template>
    <template v-else>{{ typed('weight') ?? pounds }}</template>
  </button>
  <button
    class="cell num"
    :aria-pressed="field === 'reps'"
    :aria-label="`${name} reps, ${entry.reps}`"
    @click="emit('pick', 'reps')"
  >
    {{ typed('reps') ?? entry.reps }}
  </button>
</template>
<style scoped>
.cell {
  flex: 1; min-width: 44px; min-height: var(--tap); display: flex; align-items: center; justify-content: center; gap: 6px;
  font-weight: 600; font-size: var(--t4); border-radius: var(--r); white-space: nowrap;
}
.cell small { font-weight: 500; font-size: var(--t2); color: var(--muted); }
.cell[aria-pressed='true'] { background: var(--raised); box-shadow: inset 0 0 0 2px var(--ink); }
.cell:focus-visible { outline-offset: -3px; }
</style>
