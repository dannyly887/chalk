<script lang="ts">
/** A new exercise that was closed before saving, offered again next time. */
const unfinished: { exercise?: Exercise } = {}
</script>
<script setup lang="ts">
import { computed, onBeforeUnmount, reactive } from 'vue'
import { EQUIPMENT, MUSCLES, type Exercise, type Muscle } from '../types'
import { save, toast } from '../store'
import { cap } from '../lib/format'
import { uuid } from '../lib/ids'
import { defaultStack, dumbbellsFor } from '../lib/seed'
import Segments from './Segments.vue'

const props = defineProps<{ exercise?: Exercise; name?: string; muscle?: Muscle | null }>()
const emit = defineEmits<{ saved: [Exercise] }>()
const kept = !props.exercise && (!props.name || props.name === unfinished.exercise?.name) ? unfinished.exercise : undefined
const existing = props.exercise ?? kept
const draft = reactive<Exercise>(
  existing
    ? { ...existing }
    : {
        id: uuid(), name: props.name ?? '', muscle: props.muscle ?? 'chest', equipment: 'dumbbell',
        unilateral: false, note: '', stack: null, updatedAt: 0, deleted: false,
      },
)
const held = computed({ get: () => dumbbellsFor(draft), set: (n) => { draft.dumbbells = n } })
let done = false
async function submit() {
  draft.name = draft.name.trim()
  if (!draft.name) return
  done = true
  unfinished.exercise = undefined
  // New cable and Smith exercises start with plate entry; moving off those drops it.
  if (!props.exercise || props.exercise.equipment !== draft.equipment) draft.stack = defaultStack(draft.name, draft.equipment)
  await save('exercises', { ...draft })
  emit('saved', { ...draft })
}
// Closing the sheet keeps what you typed: edits are saved, and a new exercise waits here.
onBeforeUnmount(() => {
  if (done) return
  const was = props.exercise
  if (!was) { if (draft.name.trim()) unfinished.exercise = { ...draft }; return }
  if (!draft.name.trim() || JSON.stringify(draft) === JSON.stringify(was)) return
  void submit()
  toast(`Saved changes to ${draft.name}.`, 'Undo', () => void save('exercises', { ...was }))
})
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
      <label class="field">
        Main muscle
        <select v-model="draft.muscle"><option v-for="m in MUSCLES" :key="m" :value="m">{{ cap(m) }}</option></select>
      </label>
      <label class="field">
        Equipment
        <select v-model="draft.equipment"><option v-for="q in EQUIPMENT" :key="q" :value="q">{{ cap(q) }}</option></select>
      </label>
    </div>
    <div v-if="draft.equipment === 'dumbbell'" class="field">
      Dumbbells used
      <Segments v-model="held" label="Dumbbells used" :options="[{ value: 1, label: 'One' }, { value: 2, label: 'One in each hand' }]" />
    </div>
    <div class="rows">
      <label>
        <span class="grow">Log left and right separately</span>
        <input v-model="draft.unilateral" type="checkbox" class="switch" />
      </label>
    </div>
    <label class="field">Note<textarea
      v-model="draft.note"
      rows="2"
      maxlength="500"
      placeholder="Seat height, grip, cues"
    /></label>
    <button class="btn main">Save exercise</button>
  </form>
</template>
