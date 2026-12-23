<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { exercise, lifter, remove, state, unit } from '../store'
import { cap, plural, shortDate } from '../lib/format'
import { fmt } from '../lib/units'
import { seriesFor, type Metric } from '../lib/stats'
import type { Side } from '../types'
import ExerciseForm from '../components/ExerciseForm.vue'
import ExerciseHistory from '../components/ExerciseHistory.vue'
import Icon from '../components/Icon.vue'
import LineChart from '../components/LineChart.vue'
import Segments from '../components/Segments.vue'
import Sheet from '../components/Sheet.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const ex = computed(() => exercise(props.id))
const NAME: Record<Side, string> = { both: 'Both sides', left: 'Left', right: 'Right' }
const METRICS: { value: Metric; label: string; long: string }[] = [
  { value: 'orm', label: 'Est. max', long: 'Estimated 1-rep max' },
  { value: 'weight', label: 'Weight', long: 'Heaviest set' },
  { value: 'reps', label: 'Reps', long: 'Most reps in a set' },
  { value: 'volume', label: 'Volume', long: 'Weight times reps, whole session' },
]
const RANGES = [{ value: 90, label: '3 months' }, { value: 365, label: '1 year' }, { value: 0, label: 'All' }]
const all = (m: Metric) => seriesFor(props.id, state.workouts, m, unit.value, lifter)
const metric = ref<Metric>(all('orm').length ? 'orm' : all('weight').length ? 'weight' : 'reps')
const range = ref(0)
const chosen = computed(() => METRICS.find((m) => m.value === metric.value) ?? METRICS[0])
const chartUnit = computed(() => (metric.value === 'reps' ? 'reps' : unit.value))
const series = computed(() => {
  const from = range.value ? Date.now() - range.value * 86_400_000 : 0
  return all(metric.value)
    .map((s) => ({ key: s.side, name: NAME[s.side], color: `var(--${s.side})`, points: s.points.filter((p) => p.t >= from) }))
    .filter((s) => s.points.length)
})
/** The answer the chart is there to give: am I getting stronger at this? */
const trends = computed(() => series.value.flatMap(({ key, name, points }) => {
  const [first, last] = [points[0], points[points.length - 1]]
  if (first === last) return []
  const change = last.v - first.v
  const amount = `${fmt(Math.abs(change), 1)} ${chartUnit.value} (${fmt(Math.abs(change / first.v) * 100, 0)}%)`
  const text = Math.abs(change) < 0.05 ? 'No change' : `${change > 0 ? 'Up' : 'Down'} ${amount}`
  return [{ key, text: `${series.value.length > 1 ? `${name}: ` : ''}${text} since ${shortDate(first.t)}` }]
}))
const done = computed(() => state.workouts.some((w) => w.items.some((i) => i.exerciseId === props.id)))
const editing = ref(false)
const removing = ref(false)
const usedIn = computed(() => state.routines.filter((r) => r.items.some((i) => i.exerciseId === props.id)))
async function erase() {
  await remove('exercises', props.id)
  void router.push('/progress')
}
</script>
<template>
  <main v-if="ex" class="page">
    <header class="top">
      <button class="iconbtn" aria-label="Back" @click="router.back()"><Icon name="back" /></button>
      <h1>{{ ex.name }}</h1>
      <button
        v-if="!ex.deleted"
        class="iconbtn"
        aria-label="Edit exercise"
        @click="editing = true"
      >
        <Icon name="edit" />
      </button>
    </header>
    <p class="muted">
      {{ cap(ex.muscle) }}, {{ ex.equipment }}<template v-if="ex.unilateral">, left and right</template>.
      <template v-if="ex.deleted">Deleted, kept for your history.</template>
      <template v-if="ex.note">{{ ex.note }}</template>
    </p>
    <section v-if="done" class="stack">
      <h2>{{ chosen.long }}</h2>
      <p v-for="t in trends" :key="t.key" class="trend">{{ t.text }}</p>
      <LineChart
        v-if="series.length"
        :series="series"
        :unit="chartUnit"
        :label="chosen.long"
      />
      <p v-else-if="metric === 'orm'" class="muted">The estimate needs a set of 12 reps or fewer with weight.</p>
      <p v-else class="muted">Nothing logged in this range.</p>
      <Segments v-model="metric" label="What to chart" :options="METRICS" />
      <Segments v-model="range" label="Range" :options="RANGES" />
    </section>
    <ExerciseHistory :exercise="ex" />
    <button v-if="!ex.deleted" class="btn line danger" @click="removing = true"><Icon name="trash" />Delete exercise</button>
  </main>
  <main v-else class="page">
    <h1>Exercise not found</h1>
    <RouterLink class="btn" to="/progress">Back to progress</RouterLink>
  </main>
  <Sheet v-if="editing" title="Edit exercise" @close="editing = false"><ExerciseForm :exercise="ex" @saved="editing = false" /></Sheet>
  <Sheet v-if="removing" :title="`Delete ${ex?.name}?`" @close="removing = false">
    <p>
      It leaves the exercise list. Past workouts keep it.
      <template v-if="usedIn.length">
        {{ plural(usedIn.length, 'routine still uses', 'routines still use') }} it: {{ usedIn.map((r) => r.name).join(', ') }}.
      </template>
    </p>
    <button class="btn danger" @click="erase">Delete exercise</button>
    <button class="btn line" @click="removing = false">Keep it</button>
  </Sheet>
</template>
<style scoped>
.trend { font: 700 var(--t4)/1.15 var(--cond); }
</style>
