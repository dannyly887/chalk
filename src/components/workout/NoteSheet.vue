<script setup lang="ts">
import { ref } from 'vue'
import { save } from '../../store'
import type { Exercise } from '../../types'
import Sheet from '../Sheet.vue'

const props = defineProps<{ exercise: Exercise }>()
const emit = defineEmits<{ close: [] }>()
const note = ref(props.exercise.note)

// However the sheet is closed, the note is kept.
function done() {
  const text = note.value.trim()
  if (text !== props.exercise.note) void save('exercises', { ...props.exercise, note: text })
  emit('close')
}
</script>
<template>
  <Sheet title="Exercise note" @close="done">
    <label class="field">
      Shown every time you do {{ exercise.name }}
      <textarea
        v-model="note"
        rows="4"
        maxlength="500"
        placeholder="Seat height, grip, cues"
      />
    </label>
    <button class="btn main" @click="done">Save note</button>
  </Sheet>
</template>
