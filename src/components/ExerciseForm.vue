<script setup lang="ts">
import { reactive } from 'vue'
import { EQUIPMENT, MUSCLES, type Exercise, type Muscle } from '../types'
import { save } from '../store'
import { cap } from '../lib/format'
import { uuid } from '../lib/ids'
import { defaultStack } from '../lib/seed'

const props = defineProps<{ exercise?: Exercise; name?: string; muscle?: Muscle | null }>()
const emit = defineEmits<{ saved: [Exercise] }>()
const draft = reactive<Exercise>(
  props.exercise
    ? { ...props.exercise }
    : { id: uuid(), name: props.name ?? '', muscle: props.muscle ?? 'chest', equipment: 'dumbbell', unilateral: false, note: '', stack: null, updatedAt: 0, deleted: false },
)
async function submit() {
  draft.name = draft.name.trim()
  if (!draft.name) return
  // New cable and Smith exercises start with plate entry; moving off those drops it.
  if (!props.exercise || props.exercise.equipment !== draft.equipment) draft.stack = defaultStack(draft.name, draft.equipment)
  await save('exercises', { ...draft })
  emit('saved', { ...draft })
}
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
      <label class="field">Main muscle<select v-model="draft.muscle"><option v-for="m in MUSCLES" :key="m" :value="m">{{ cap(m) }}</option></select></label>
      <label class="field">Equipment<select v-model="draft.equipment"><option v-for="q in EQUIPMENT" :key="q" :value="q">{{ cap(q) }}</option></select></label>
    </div>
    <div class="rows"><label><span class="grow">Log left and right separately</span><input v-model="draft.unilateral" type="checkbox" class="switch" /></label></div>
    <label class="field">Note<textarea
      v-model="draft.note"
      rows="2"
      maxlength="500"
      placeholder="Seat height, grip, cues"
    /></label>
    <button class="btn main">Save exercise</button>
  </form>
</template>
