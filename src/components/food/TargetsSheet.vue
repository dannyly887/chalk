<script setup lang="ts">
import { computed, ref } from 'vue'
import { state } from '../../store'
import { proteinFor } from '../../lib/food'
import { fmt } from '../../lib/units'
import Sheet from '../Sheet.vue'
import Stepper from '../Stepper.vue'

const emit = defineEmits<{ close: [] }>()
const body = computed(() => state.bodyweights.at(-1))
const protein = ref(state.settings.proteinTarget || (body.value ? proteinFor(body.value) : 0))
const kcal = ref(state.settings.kcalTarget || 0)
function save() {
  state.settings.proteinTarget = protein.value
  state.settings.kcalTarget = kcal.value
  emit('close')
}
</script>
<template>
  <Sheet title="Daily targets" @close="emit('close')">
    <Stepper
      v-model="protein"
      label="g protein"
      name="Protein target, in grams"
      whole
      :step="5"
      :max="500"
    />
    <p class="muted small">
      <template v-if="body">
        At {{ fmt(body.weight) }} {{ body.unit }}, about {{ proteinFor(body) }} g is enough to build muscle (1.6 g per kg).
      </template>
      <template v-else>Log your body weight under Progress to get a suggestion.</template>
    </p>
    <Stepper
      v-model="kcal"
      label="calories"
      name="Calorie target"
      whole
      :step="50"
      :max="9999"
    />
    <p class="muted small">0 means no target.</p>
    <template #foot><button class="btn main" @click="save">Save targets</button></template>
  </Sheet>
</template>
