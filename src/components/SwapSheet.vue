<script setup lang="ts">
import { computed, ref } from 'vue'
import { exercise, exerciseName, gymHas, liveExercises, state } from '../store'
import type { Exercise } from '../types'
import ExercisePicker from './ExercisePicker.vue'
import Segments from './Segments.vue'

const props = defineProps<{ exerciseId: string; original: string; canKeep: boolean }>()
const emit = defineEmits<{ close: []; pick: [id: string, always: boolean] }>()
const always = ref(false)

const sections = computed(() => {
  const now = exercise(props.exerciseId)
  const ok = (e: Exercise | undefined): e is Exercise => !!e && !e.deleted && e.id !== props.exerciseId && gymHas(e)
  const lastDone = new Map<string, number>()
  const before = new Set<string>(props.original !== props.exerciseId ? [props.original] : [])
  for (const w of state.workouts) for (const i of w.items) {
    if (!lastDone.has(i.exerciseId)) lastDone.set(i.exerciseId, w.startedAt)
    if (i.swappedFrom === props.original) before.add(i.exerciseId)
  }
  // Closest name first ("Lateral Raise" for "Lateral Raise"), then what you did most recently.
  // Exercises already in today's workout go last.
  const gear = new Set(['smith', 'cable', 'dumbbell', 'barbell', 'machine', 'kettlebell', 'band', 'single', 'arm', 'leg'])
  const words = (s = '') => s.toLowerCase().split(/[^a-z]+/).filter((x) => x && !gear.has(x))
  const mine = new Set(words(now?.name))
  const today = new Set(state.active?.items.map((i) => i.exerciseId))
  const rank = (e: Exercise) => (today.has(e.id) ? -1e18 : 0) + words(e.name).filter((x) => mine.has(x)).length * 1e15 + (lastDone.get(e.id) ?? 0)
  return [
    { title: 'Swapped before', items: [...before].map(exercise).filter(ok) },
    { title: 'Same muscle', items: liveExercises.value.filter((e) => ok(e) && e.muscle === now?.muscle && !before.has(e.id)).sort((a, b) => rank(b) - rank(a)) },
  ]
})
</script>
<template>
  <ExercisePicker
    :title="`Swap ${exerciseName(exerciseId)}`"
    :exclude="exerciseId"
    :sections="sections"
    @close="emit('close')"
    @pick="emit('pick', $event[0], always)"
  >
    <Segments
      v-if="canKeep"
      v-model="always"
      label="How long to swap for"
      :options="[{ value: false, label: 'Just today' }, { value: true, label: 'Every time' }]"
    />
  </ExercisePicker>
</template>
