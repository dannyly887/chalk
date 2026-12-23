<script setup lang="ts">
import { computed, ref } from 'vue'
import { liveExercises, state, unit } from '../store'
import { ago, cap, plural, shortDate } from '../lib/format'
import { showWeight } from '../lib/units'
import { shiftWeek, weeklySets, weekStart } from '../lib/stats'
import { MUSCLES } from '../types'
import ExerciseForm from '../components/ExerciseForm.vue'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'

const week = ref(weekStart(Date.now()))
const thisWeek = computed(() => week.value === weekStart(Date.now()))
const sets = computed(() => weeklySets(week.value, state.workouts, state.exercises))
const most = computed(() => Math.max(10, ...sets.value.values()))
const total = computed(() => [...sets.value.values()].reduce((a, b) => a + b, 0))

const q = ref('')
const adding = ref(false)
const lastDone = computed(() => {
  const m = new Map<string, number>()
  for (const w of state.workouts) for (const i of w.items) if (!m.has(i.exerciseId)) m.set(i.exerciseId, w.startedAt)
  return m
})
const list = computed(() => {
  const words = q.value.toLowerCase().split(/\s+/).filter(Boolean)
  return liveExercises.value
    .filter((e) => (words.length ? words.every((x) => `${e.name} ${e.muscle}`.toLowerCase().includes(x)) : lastDone.value.has(e.id)))
    .sort((a, b) => (lastDone.value.get(b.id) ?? 0) - (lastDone.value.get(a.id) ?? 0))
})
const body = computed(() => state.bodyweights.at(-1))
</script>
<template>
  <main class="page">
    <header class="top"><h1>Progress</h1></header>
    <section class="card stack">
      <div class="weeks">
        <button class="iconbtn" aria-label="Previous week" @click="week = shiftWeek(week, -1)"><Icon name="back" /></button>
        <div><h2>Sets per muscle</h2><span class="muted small">{{ thisWeek ? 'This week' : `Week of ${shortDate(week)}` }}, {{ plural(total, 'working set') }}</span></div>
        <button
          class="iconbtn"
          aria-label="Next week"
          :disabled="thisWeek"
          @click="week = shiftWeek(week, 1)"
        >
          <Icon name="right" />
        </button>
      </div>
      <dl class="bars">
        <div v-for="m in MUSCLES" :key="m">
          <dt>{{ cap(m) }}</dt>
          <dd><span v-if="sets.get(m)" class="bar" :style="{ width: `${((sets.get(m) ?? 0) / most) * 84}%` }" /><b :class="{ muted: !sets.get(m) }">{{ sets.get(m) ?? 0 }}</b></dd>
        </div>
      </dl>
      <p class="muted small">Counts each exercise’s main muscle. Left and right together are one set.</p>
    </section>

    <RouterLink to="/body" class="card link"><span class="grow"><h3>Body weight</h3><span class="muted small">{{ body ? `${showWeight(body.weight, body.unit, unit)} ${unit} on ${shortDate(new Date(`${body.day}T12:00`).getTime())}` : 'Log your weight and see the trend' }}</span></span><Icon name="right" class="muted" /></RouterLink>

    <h2>Exercises</h2>
    <input
      v-model="q"
      class="search"
      type="search"
      placeholder="Search all exercises"
      aria-label="Search all exercises"
      autocomplete="off"
    />
    <div v-if="list.length" class="rows">
      <RouterLink v-for="e in list" :key="e.id" :to="`/exercise/${e.id}`">
        <span class="grow"><span>{{ e.name }}</span><span class="muted small">{{ cap(e.muscle) }}, {{ lastDone.has(e.id) ? ago(lastDone.get(e.id)!) : 'not done yet' }}</span></span><Icon name="right" class="muted" />
      </RouterLink>
    </div>
    <p v-else class="muted">{{ q ? 'No exercise matches.' : 'Exercises you have done show up here, with records and charts.' }}</p>
    <button class="btn line" @click="adding = true"><Icon name="plus" />New exercise</button>
  </main>
  <Sheet v-if="adding" title="New exercise" @close="adding = false"><ExerciseForm :name="q" @saved="adding = false; q = $event.name" /></Sheet>
</template>
<style scoped>
.weeks { display: flex; align-items: center; text-align: center; margin: -6px -10px 0; } .weeks > div { flex: 1; }
.bars { display: grid; gap: 4px; }
.bars > div { display: grid; grid-template-columns: 92px 1fr; align-items: center; min-height: 24px; }
dd { margin: 0; display: flex; align-items: center; gap: 8px; border-left: 1px solid var(--line); min-height: 24px; }
.bar { height: 14px; background: var(--both); border-radius: 0 4px 4px 0; }
dd b { font-variant-numeric: tabular-nums; font-weight: 600; } dd .muted { padding-left: 0; font-weight: 400; margin-left: 8px; }
.link { display: flex; align-items: center; gap: 12px; }
</style>
