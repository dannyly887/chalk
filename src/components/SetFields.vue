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
