<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { exercise, exerciseName, finishActive, lifter, save, state, toast, unit } from '../../store'
import { stopRest } from '../../rest'
import { cap, duration, load, plural } from '../../lib/format'
import { changesToKeep, lastActivity, logged } from '../../lib/session'
import { summary, tallyOf, weeklySets, weekStart, workoutChanges, workoutMarks } from '../../lib/stats'
import type { Routine, Workout } from '../../types'
import Sheet from '../Sheet.vue'

const props = defineProps<{ workout: Workout; allDone: boolean }>()
const emit = defineEmits<{ close: []; discard: []; note: [string] }>()
const router = useRouter()
const done = computed(() => logged(props.workout))
const totals = computed(() => summary(done.value, unit.value, lifter))
const changes = computed(() => workoutChanges(done.value, state.workouts, unit.value))
const marks = computed(() => {
  const all = workoutMarks(done.value, state.workouts, lifter)
  return done.value.items.flatMap((i) => i.groups.flatMap((g) => g.entries.flatMap((e) => {
    const what = all.get(e)
    return what ? [{ id: i.exerciseId, what, set: `${load(e, unit.value, exercise(i.exerciseId))} × ${e.reps}` }] : []
  })))
})
const muscles = computed(() =>
  [...weeklySets(weekStart(done.value.startedAt), [done.value], state.exercises)].filter(([, n]) => n).sort((a, b) => b[1] - a[1]))

const routine = computed(() => state.routines.find((r) => r.id === props.workout.routineId))
const news = computed(() => (routine.value ? changesToKeep(routine.value, done.value) : null))
const newsText = computed(() => {
  const n = news.value
  if (!n) return ''
  return [
    n.swaps && plural(n.swaps, 'swap'), n.sets && plural(n.sets, 'extra set'), n.added && plural(n.added, 'added exercise'),
  ].filter(Boolean).join(', ')
})
const keep = ref(false)

const saving = ref(false)
const failed = ref(false)
async function finish() {
  const plan = keep.value && routine.value && news.value ? { routine: routine.value, items: news.value.items } : null
  saving.value = true
  const saved = await finishActive()
  saving.value = false
  failed.value = !saved
  if (!saved) return
  stopRest()
  await router.replace(`/history/${saved.id}`)
  if (!plan) return toast('Workout saved.')
  const before: Routine = JSON.parse(JSON.stringify(plan.routine))
  await save('routines', { ...plan.routine, items: plan.items })
  toast(`Workout saved. ${before.name} updated.`, 'Undo update', () => void save('routines', before))
}
</script>
<template>
  <Sheet :title="totals.sets ? `Finish ${workout.name}?` : 'Nothing logged yet'" @close="emit('close')">
    <template v-if="totals.sets">
      <p>
        {{ plural(totals.sets, 'set') }} in {{ duration(lastActivity(workout) - workout.startedAt) }}.
        <template v-if="!allDone">Sets you didn’t log are left out.</template>
      </p>
      <section v-if="changes.length">
        <h3>Since last time: {{ tallyOf(changes) }}</h3>
        <ul>
          <li v-for="c in changes" :key="c.item.id">
            <span class="grow">{{ exerciseName(c.item.exerciseId) }}</span>
            <span :class="c.dir === 1 ? 'up' : 'muted'">{{ c.text }}</span>
          </li>
        </ul>
      </section>
      <section v-if="marks.length">
        <h3>{{ plural(marks.length, 'PR') }}</h3>
        <ul>
          <li v-for="(m, n) in marks" :key="n">
            <span class="grow">{{ exerciseName(m.id) }}<small class="muted">{{ m.what }}</small></span>
            <b class="num">{{ m.set }}</b>
          </li>
        </ul>
      </section>
      <section>
        <h3>Muscles worked</h3>
        <ul>
          <li v-for="[m, n] in muscles" :key="m">
            <span class="grow">{{ cap(m) }}</span><span class="muted">{{ plural(n, 'set') }}</span>
          </li>
        </ul>
      </section>
      <label class="field">
        Workout note
        <textarea
          :value="workout.note"
          rows="2"
          maxlength="1000"
          placeholder="How it went"
          @input="emit('note', ($event.target as HTMLTextAreaElement).value)"
        />
      </label>
    </template>
    <p v-else>Log at least one working set to save this workout.</p>
    <button class="btn line danger" @click="emit('discard')">Discard workout</button>
    <template v-if="totals.sets" #foot>
      <div class="end">
        <label v-if="news" class="keep">
          <span class="grow">Keep today’s changes<small class="muted">{{ newsText }}, saved to {{ routine?.name }}</small></span>
          <input v-model="keep" type="checkbox" class="switch" />
        </label>
        <p v-if="failed" class="error" role="alert">
          Not saved. Your sets are still here. Free up some space on your phone, then try again.
        </p>
        <button class="btn main" :disabled="saving" @click="finish">Save workout</button>
      </div>
    </template>
  </Sheet>
</template>
<style scoped>
h3 { padding-bottom: var(--s1); }
li { display: flex; align-items: center; gap: var(--s2); min-height: 40px; border-top: 1px solid var(--line); }
small { display: block; font-size: var(--t2); font-weight: 400; }
b { font-weight: 600; }
.up { color: var(--done); }
.end { flex: 1; display: grid; gap: var(--s2); }
.keep { display: flex; align-items: center; gap: var(--s3); min-height: var(--tap); font-weight: 500; }
</style>
