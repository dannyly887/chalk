<script setup lang="ts">
import { computed, ref } from 'vue'
import { eaten, inUnit, type Amount } from '../../lib/food'
import { fmt, stepTo } from '../../lib/units'
import type { FoodUnit, Serving } from '../../types'
import NumberPad from '../NumberPad.vue'
import Segments from '../Segments.vue'
import Sheet from '../Sheet.vue'

/** How much of a food was eaten, for a new entry or one already logged. */
const props = defineProps<{ food: Serving; start: Amount; action: string }>()
const emit = defineEmits<{ close: []; save: [Amount] }>()

const by = ref<Amount>({ amount: props.start.amount, unit: props.start.unit })
const draft = ref<string | null>(null)
const unit = computed({
  get: () => by.value.unit,
  set: (to: FoodUnit) => { by.value = inUnit({ ...by.value, grams: props.food.grams }, to); draft.value = null },
})
const has = computed(() => eaten({ ...props.food, ...by.value }))
const step = computed(() => (by.value.unit === 'g' ? 10 : by.value.unit === 'oz' ? 1 : 0.5))
const name = computed(() => ({ serving: 'Servings', g: 'Grams', oz: 'Ounces' })[by.value.unit])
/** An amount can't be 0, so stepping down stops at the last one above it. */
const down = (n: number) => stepTo(n, step.value, -1) || n
function save() {
  if (by.value.amount > 0) emit('save', by.value)
}
</script>
<template>
  <Sheet :title="food.name" @close="emit('close')">
    <p class="muted">One serving is {{ food.serving }}{{ food.grams ? ` (${fmt(food.grams)} g)` : '' }}.</p>
    <div class="amount">
      <button class="cell num" aria-pressed="true" :aria-label="`${name}, ${fmt(by.amount)}`">{{ draft ?? fmt(by.amount) }}</button>
      <Segments
        v-if="food.grams"
        v-model="unit"
        class="grow"
        label="Measured in"
        :options="[{ value: 'serving', label: 'Servings' }, { value: 'g', label: 'g' }, { value: 'oz', label: 'oz' }]"
      />
      <span v-else class="grow">× {{ food.serving }}</span>
    </div>
    <p class="has num">
      <span><b>{{ fmt(has.kcal, 0) }}</b> cal</span><span><b>{{ fmt(has.protein, 0) }} g</b> protein</span>
    </p>
    <NumberPad
      v-model:draft="draft"
      :name="name"
      :value="by.amount"
      :max="9999"
      :up="(n) => stepTo(n, step, 1)"
      :down="down"
      @set="by.amount = $event || by.amount"
    >
      <button class="btn main" @click="save">{{ action }}</button>
    </NumberPad>
    <slot />
  </Sheet>
</template>
<style scoped>
.amount { display: flex; align-items: center; gap: var(--s3); }
.amount .cell { max-width: 96px; }
.has { display: flex; gap: var(--s5); }
.has b { font: 600 var(--t5)/1.2 var(--text); }
</style>
