<script setup lang="ts">
import { computed, watch } from 'vue'
import { unit } from '../store'
import { stackLoad, toPlain } from '../lib/stack'
import { stepTo, type Loader } from '../lib/units'
import type { Load, SetEntry, StackSpec } from '../types'
import NumberPad from './NumberPad.vue'
import type { Field } from './SetFields.vue'

const props = defineProps<{ entry: SetEntry; spec: StackSpec | null; loads: Loader }>()
const field = defineModel<Field>('field', { required: true })
const draft = defineModel<string | null>('draft', { required: true })
const emit = defineEmits<{ load: [Load]; reps: [number] }>()

const pin = computed(() => (props.spec ? props.entry.stack : null))
const ones = { whole: true, up: (n: number) => stepTo(n, 1, 1), down: (n: number) => stepTo(n, 1, -1) }
const now = computed(() => {
  if (field.value === 'reps') return { name: 'Reps', value: props.entry.reps, max: 200, ...ones }
  if (pin.value && props.spec) return { name: 'Plate number', value: pin.value.plates, max: props.spec.plates, ...ones }
  return { name: 'Weight', value: toPlain(props.entry, unit.value).weight, max: 9999, up: props.loads.up, down: props.loads.down }
})
watch([() => props.entry, field, () => !pin.value, unit], () => { draft.value = null })

function set(n: number) {
  if (field.value === 'reps') emit('reps', n)
  else if (pin.value && props.spec) emit('load', stackLoad({ ...pin.value, plates: n }, props.spec))
  else emit('load', { weight: n, unit: unit.value, stack: null })
}
</script>
<template>
  <NumberPad v-bind="now" v-model:draft="draft" @set="set"><slot /></NumberPad>
</template>
