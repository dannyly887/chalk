<script setup lang="ts">
import { computed, ref } from 'vue'
import { exercise, exerciseName, lastDone, lifter, searchExercises, state, unit } from '../store'
import { ago, cap, dayTime, load, shortDate } from '../lib/format'
import { showWeight } from '../lib/units'
import { recentRecords, shiftWeek, weeklySets, weekStart } from '../lib/stats'
import { MUSCLES } from '../types'
import ExerciseForm from '../components/ExerciseForm.vue'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'

const week = ref(weekStart(Date.now()))
const thisWeek = computed(() => week.value === weekStart(Date.now()))
const sets = computed(() => weeklySets(week.value, state.workouts, state.exercises))
const before = computed(() => weeklySets(shiftWeek(week.value, -1), state.workouts, state.exercises))
const most = computed(() => Math.max(10, ...sets.value.values()))
const records = computed(() => recentRecords(state.workouts, unit.value, lifter, 5))

const q = ref('')
const adding = ref(false)
const list = computed(() =>
  searchExercises(q.value)
    .filter((e) => q.value.trim() || lastDone.value.has(e.id))
    .sort((a, b) => (lastDone.value.get(b.id) ?? 0) - (lastDone.value.get(a.id) ?? 0)))
const body = computed(() => state.bodyweights.at(-1))
</script>
<template>
  <main class="page">
    <header class="top"><h1>Progress</h1></header>
    <template v-if="state.workouts.length">
      <h2>Recent records</h2>
      <div v-if="records.length" class="rows">
        <RouterLink v-for="r in records" :key="r.exerciseId" :to="`/exercise/${r.exerciseId}`">
          <span class="grow">
            <span>{{ exerciseName(r.exerciseId) }}</span>
            <span class="muted small">{{ r.record.label }}{{ r.side === 'both' ? '' : `, ${r.side}` }}, {{ ago(r.record.at) }}</span>
          </span>
          <b v-if="r.record.set" class="best num">{{ load(r.record.set, unit, exercise(r.exerciseId)) }} × {{ r.record.set.reps }}</b>
        </RouterLink>
      </div>
      <p v-else class="muted">Beat an earlier session and it shows up here.</p>
    </template>

    <div class="weeks">
      <h2 class="grow">Sets per muscle</h2>
      <button class="iconbtn" aria-label="Previous week" @click="week = shiftWeek(week, -1)"><Icon name="back" /></button>
      <button
        class="iconbtn"
        aria-label="Next week"
        :disabled="thisWeek"
        @click="week = shiftWeek(week, 1)"
      >
        <Icon name="right" />
      </button>
    </div>
    <table>
      <thead>
        <tr>
          <th>Main muscle</th>
          <th colspan="2">{{ thisWeek ? 'This week' : shortDate(week) }}</th>
          <th>{{ thisWeek ? 'Last week' : 'Week before' }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="m in MUSCLES" :key="m">
          <th>{{ cap(m) }}</th>
          <td class="track"><span class="bar" :style="{ width: `${((sets.get(m) ?? 0) / most) * 100}%` }" /></td>
          <td class="num"><b>{{ sets.get(m) ?? 0 }}</b></td>
          <td class="num muted">{{ before.get(m) ?? 0 }}</td>
        </tr>
      </tbody>
    </table>
    <p class="muted small">Left and right together are one set. Warm-ups and drop sets aren’t counted.</p>

    <h2>Body weight</h2>
    <div class="rows">
      <RouterLink to="/body">
        <span class="grow">
          <span class="sr">Body weight, </span>
          {{ body ? shortDate(dayTime(body.day)) : 'Log your weight and see the trend' }}
        </span>
        <b v-if="body" class="best num">{{ showWeight(body.weight, body.unit, unit) }} {{ unit }}</b>
        <Icon name="right" class="muted" />
      </RouterLink>
    </div>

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
        <span class="grow">
          <span>{{ e.name }}</span>
          <span class="muted small">{{ cap(e.muscle) }}, {{ lastDone.has(e.id) ? ago(lastDone.get(e.id) ?? 0) : 'not done yet' }}</span>
        </span>
        <Icon name="right" class="muted" />
      </RouterLink>
    </div>
    <p v-else class="muted">{{ q ? 'No exercise matches.' : 'Exercises you have done show up here, with records and charts.' }}</p>
    <button class="btn line" @click="adding = true"><Icon name="plus" />New exercise</button>
  </main>
  <Sheet v-if="adding" title="New exercise" @close="adding = false">
    <ExerciseForm :name="q" @saved="adding = false; q = $event.name" />
  </Sheet>
</template>
<style scoped>
.best { font: 700 var(--t4)/1 var(--cond); }
.weeks { display: flex; align-items: center; margin: var(--s4) calc(-1 * var(--s3)) 0 0; }
table { width: 100%; border-collapse: collapse; }
th { font-weight: 500; text-align: left; }
thead th { color: var(--muted); font-size: var(--t2); padding-bottom: var(--s1); }
thead th { white-space: nowrap; }
thead th:last-child, td:last-child { text-align: right; }
tbody tr { height: 30px; }
tbody th { width: 112px; }
.track { width: 45%; }
.bar { display: block; height: 14px; background: var(--both); }
td.num { padding-left: var(--s2); }
</style>
