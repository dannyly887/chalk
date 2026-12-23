<script setup lang="ts">
import { reactive } from 'vue'
import { save } from '../../store'
import { uuid } from '../../lib/ids'
import type { Food } from '../../types'

const props = defineProps<{ food?: Food; name?: string }>()
const emit = defineEmits<{ saved: [Food] }>()
const draft = reactive({
  name: props.food?.name ?? props.name ?? '',
  serving: props.food?.serving ?? '1 serving',
  // An emptied number box holds ''.
  grams: (props.food?.grams ?? '') as number | '',
  kcal: (props.food?.kcal ?? '') as number | '',
  protein: (props.food?.protein ?? '') as number | '',
})
async function submit() {
  const name = draft.name.trim()
  if (!name) return
  const food: Food = {
    id: props.food?.id ?? uuid(), updatedAt: props.food?.updatedAt ?? 0, deleted: false,
    name, serving: draft.serving.trim() || '1 serving', grams: draft.grams || null, kcal: draft.kcal || 0, protein: draft.protein || 0,
  }
  await save('foods', food)
  emit('saved', food)
}
const number = { type: 'number', inputmode: 'decimal', min: 0, max: 9999, step: 'any', autocomplete: 'off' } as const
</script>
<template>
  <form class="stack" @submit.prevent="submit">
    <label class="field">Name<input
      v-model="draft.name"
      required
      maxlength="60"
      autocomplete="off"
    /></label>
    <div class="pair">
      <label class="field">One serving is<input
        v-model="draft.serving"
        maxlength="30"
        placeholder="1 scoop"
        autocomplete="off"
      /></label>
      <label class="field">Grams, if known<input v-model.number="draft.grams" v-bind="number" /></label>
    </div>
    <div class="pair">
      <label class="field">Calories<input v-model.number="draft.kcal" v-bind="number" required /></label>
      <label class="field">Protein, g<input v-model.number="draft.protein" v-bind="number" required /></label>
    </div>
    <p class="muted small">Calories and protein in one serving, as on the label.</p>
    <button class="btn main">Save food</button>
  </form>
</template>
