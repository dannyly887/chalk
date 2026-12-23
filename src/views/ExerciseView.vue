<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { exercise, lifter, remove, state, unit } from '../store'
import { cap, groupText, load, plural, shortDate } from '../lib/format'
import { fmt } from '../lib/units'
import { liftsBody, recordsFor, seriesFor, type Metric } from '../lib/stats'
import type { Side } from '../types'
import ExerciseForm from '../components/ExerciseForm.vue'
import Icon from '../components/Icon.vue'
import LineChart from '../components/LineChart.vue'
import Segments from '../components/Segments.vue'
import Sheet from '../components/Sheet.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const ex = computed(() => exercise(props.id))
const NAME: Record<Side, string> = { both: 'Both sides', left: 'Left', right: 'Right' }
const METRICS: { value: Metric; label: string; long: string }[] = [
  { value: 'orm', label: 'Est. max', long: 'Estimated 1-rep max' }, { value: 'weight', label: 'Weight', long: 'Heaviest set' },
  { value: 'reps', label: 'Reps', long: 'Most reps in a set' }, { value: 'volume', label: 'Volume', long: 'Weight times reps, whole session' },
]
const all = (m: Metric) => seriesFor(props.id, state.workouts, m, unit.value, lifter)
const metric = ref<Metric>(all('orm').length ? 'orm' : all('weight').length ? 'weight' : 'reps')
const range = ref(0)
const RANGES = [{ value: 90, label: '3 months' }, { value: 365, label: '1 year' }, { value: 0, label: 'All' }]
const series = computed(() => {
  const from = range.value ? Date.now() - range.value * 86400000 : 0
  return all(metric.value).map((s) => ({ key: s.side, name: NAME[s.side], color: `var(--${s.side})`, points: s.points.filter((p) => p.t >= from) })).filter((s) => s.points.length)
})
const records = computed(() => recordsFor(props.id, state.workouts, unit.value, lifter))
const history = computed(() => state.workouts.flatMap((w) => {
  const groups = w.items.filter((i) => i.exerciseId === props.id).flatMap((i) => i.groups)
  return groups.length ? [{ w, groups }] : []
}))
const shown = ref(20)
const editing = ref(false)
const removing = ref(false)
const usedIn = computed(() => state.routines.filter((r) => r.items.some((i) => i.exerciseId === props.id)))
async function erase() { await remove('exercises', props.id); void router.push('/progress') }
</script>
<template>
  <main v-if="ex" class="page">
    <header class="top">
      <button class="iconbtn" aria-label="Back" @click="router.back()"><Icon name="back" /></button><h1>{{ ex.name }}</h1><button
        v-if="!ex.deleted"
        class="iconbtn"
        aria-label="Edit exercise"
        @click="editing = true"
      >
        <Icon name="edit" />
      </button>
    </header>
    <p class="muted">{{ cap(ex.muscle) }}, {{ ex.equipment }}<template v-if="ex.unilateral">, left and right</template><template v-if="ex.deleted">. Deleted, kept for your history</template></p>
    <p v-if="ex.note" class="card">{{ ex.note }}</p>
    <template v-if="history.length">
      <section class="card stack">
        <Segments v-model="metric" label="What to chart" :options="METRICS" />
        <LineChart
          v-if="series.length"
          :series="series"
          :unit="metric === 'reps' ? 'reps' : unit"
          :label="METRICS.find((m) => m.value === metric)!.long"
        />
        <p v-else class="muted">Nothing to chart here{{ metric === 'orm' ? '. The estimate needs a set of 12 reps or fewer with weight' : ' for this range' }}.</p>
        <Segments v-model="range" label="Range" :options="RANGES" />
      </section>
      <h2>Personal records</h2>
      <p v-if="liftsBody(ex)" class="muted small">
        <template v-if="state.bodyweights.length">Estimated max and volume include your body weight.</template>
        <template v-else><RouterLink class="link" to="/body">Log your body weight</RouterLink> to see an estimated max.</template>
      </p>
      <section v-for="s in records" :key="s.side" class="card">
        <h3 v-if="records.length > 1 || s.side !== 'both'" class="side"><i :style="{ background: `var(--${s.side})` }" />{{ NAME[s.side] }}</h3>
        <dl>
          <div v-for="r in s.records" :key="r.label">
            <dt>{{ r.label }}<span class="muted small">{{ shortDate(r.at) }}<template v-if="r.set">, {{ load(r.set, unit, ex) }} × {{ r.set.reps }}</template></span></dt>
            <dd class="num">{{ fmt(r.value, 1) }} <small>{{ r.label === 'Most reps' ? 'reps' : unit }}</small></dd>
          </div>
        </dl>
      </section>
      <h2>Every session</h2>
      <div class="rows">
        <RouterLink v-for="h in history.slice(0, shown)" :key="h.w.id" :to="`/history/${h.w.id}`">
          <span class="when">{{ shortDate(h.w.startedAt) }}</span><span class="grow num"><span v-for="g in h.groups" :key="g.id" :class="{ muted: g.kind === 'warmup' }">{{ groupText(g, unit, ex) }}<template v-if="g.kind !== 'work'"> ({{ g.kind === 'warmup' ? 'warm-up' : g.kind }})</template></span></span>
        </RouterLink>
      </div>
      <button v-if="history.length > shown" class="btn line" @click="shown += 50">Show older sessions</button>
    </template>
    <p v-else class="muted">Log this exercise once to see records and charts.</p>
    <button v-if="!ex.deleted" class="btn line danger" @click="removing = true"><Icon name="trash" />Delete exercise</button>
  </main>
  <main v-else class="page"><h1>Exercise not found</h1><RouterLink class="btn" to="/progress">Back to progress</RouterLink></main>
  <Sheet v-if="editing" title="Edit exercise" @close="editing = false"><ExerciseForm :exercise="ex" @saved="editing = false" /></Sheet>
  <Sheet v-if="removing" :title="`Delete ${ex?.name}?`" @close="removing = false">
    <p>It leaves the exercise list. Past workouts keep it.<template v-if="usedIn.length"> {{ plural(usedIn.length, 'routine still uses', 'routines still use') }} it: {{ usedIn.map((r) => r.name).join(', ') }}.</template></p>
    <button class="btn danger" @click="erase">Delete exercise</button><button class="btn line" @click="removing = false">Keep it</button>
  </Sheet>
</template>
<style scoped>

.link { font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.side { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; } .side i { width: 12px; height: 12px; border-radius: 50%; }
dl > div { display: flex; align-items: center; min-height: 50px; gap: 12px; } dl > div + div { border-top: 1px solid var(--line); }
dt { flex: 1; } dt span { display: block; }
dd { margin: 0; font: 700 26px/1 var(--cond); } dd small { font: 500 14px/1 Barlow, sans-serif; color: var(--muted); }
.when { width: 62px; flex: none; align-self: start; color: var(--muted); font-size: 14px; }
</style>
