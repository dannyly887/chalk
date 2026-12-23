<script setup lang="ts">
import { computed, ref } from 'vue'
import { exercise, exerciseName, lastDone, lifter, searchExercises, state, unit } from '../store'
import { ago, cap, dayTime, load, plural, shortDate } from '../lib/format'
import { weekAverage } from '../lib/food'
import { fmt, showWeight } from '../lib/units'
import { plannedSets, recentRecords, shiftWeek, stuckLifts, weeklySets, weekStart } from '../lib/stats'
import { MUSCLES, type Muscle } from '../types'
import ExerciseForm from '../components/ExerciseForm.vue'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'

const week = ref(weekStart(Date.now()))
const thisWeek = computed(() => week.value === weekStart(Date.now()))
const sets = computed(() => weeklySets(week.value, state.workouts, state.exercises))
const before = computed(() => weeklySets(shiftWeek(week.value, -1), state.workouts, state.exercises))
/** Only this week has a target: earlier weeks may have followed other routines. */
const plan = computed(() =>
  (thisWeek.value ? plannedSets(week.value, state.routines, state.workouts, state.exercises) : new Map<Muscle, number>()))
const muscles = computed(() => MUSCLES.filter((m) => sets.value.has(m) || before.value.has(m) || plan.value.has(m)))
const most = computed(() => Math.max(1, ...sets.value.values(), ...plan.value.values()))
const share = (n = 0) => ({ width: `${(n / most.value) * 100}%` })
const stuck = computed(() => stuckLifts(state.workouts, unit.value, lifter, shiftWeek(weekStart(Date.now()), -4)).slice(0, 5))
const records = computed(() => recentRecords(state.workouts, unit.value, lifter, 5))

const q = ref('')
const adding = ref(false)
const list = computed(() =>
  searchExercises(q.value)
    .filter((e) => q.value.trim() || lastDone.value.has(e.id))
    .sort((a, b) => (lastDone.value.get(b.id) ?? 0) - (lastDone.value.get(a.id) ?? 0)))
const food = computed(() => weekAverage(state.diary, Date.now()))
const goals = computed(() => (food.value
  ? [
      { name: 'Protein', has: food.value.protein, target: state.settings.proteinTarget, g: ' g' },
      { name: 'Calories', has: food.value.kcal, target: state.settings.kcalTarget, g: '' },
    ]
  : []))
const body = computed(() => state.bodyweights.at(-1))
</script>
<template>
  <main class="page">
    <header class="top"><h1>Progress</h1></header>
    <p v-if="!state.workouts.length" class="muted">Log your first workout to see records, stuck lifts and weekly sets here.</p>
    <template v-else>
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

      <template v-if="stuck.length">
        <h2>Stuck lifts</h2>
        <div class="rows">
          <RouterLink v-for="s in stuck" :key="s.exerciseId" :to="`/exercise/${s.exerciseId}`">
            <span class="grow">
              <span>{{ exerciseName(s.exerciseId) }}</span>
              <span class="muted small">No new best in {{ s.sessions }} sessions</span>
            </span>
            <Icon name="right" class="muted" />
          </RouterLink>
        </div>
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
      <p v-if="!muscles.length" class="muted">No sets logged in these two weeks.</p>
      <table v-else>
        <thead>
          <tr>
            <th>Main muscle</th>
            <th colspan="2">{{ thisWeek ? 'This week' : shortDate(week) }}</th>
            <th>{{ thisWeek ? 'Last week' : 'Week before' }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in muscles" :key="m">
            <th>{{ cap(m) }}</th>
            <td class="track">
              <span class="goal" :style="share(plan.get(m))" /><span class="bar" :style="share(sets.get(m))" />
            </td>
            <td class="num">
              <b>{{ sets.get(m) ?? 0 }}</b>{{ plan.has(m) ? ` of ${plan.get(m)}` : '' }}
            </td>
            <td class="num muted">{{ before.get(m) ?? 0 }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="muscles.length" class="muted small">
        {{ thisWeek ? 'The target is one round of your routines.' : '' }}
        Left and right together are one set. Warm-ups and drop sets aren’t counted.
      </p>
    </template>

    <template v-if="food">
      <h2>Food</h2>
      <p class="muted">
        Daily average over the last 7 days, from {{ plural(food.days, 'day') }} with food logged. Today isn’t counted yet.
      </p>
      <div class="rows">
        <RouterLink v-for="g in goals" :key="g.name" to="/food">
          <span class="grow">{{ g.name }}</span>
          <span class="num"><b class="best">{{ fmt(g.has, 0) }}{{ g.g }}</b>{{ g.target ? ` of ${fmt(g.target)}${g.g}` : '' }}</span>
        </RouterLink>
      </div>
    </template>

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
.best { font: 600 var(--t4)/1.2 var(--text); }
.weeks { display: flex; align-items: center; margin: var(--s4) calc(-1 * var(--s3)) 0 0; }
table { width: 100%; border-collapse: collapse; }
th { font-weight: 500; text-align: left; }
thead th { color: var(--muted); font-size: var(--t2); padding-bottom: var(--s1); }
thead th { white-space: nowrap; }
thead th:last-child, td:last-child { text-align: right; }
tbody tr { height: 30px; }
th { padding-right: var(--s3); }
.track { width: 40%; position: relative; }
.bar, .goal { position: absolute; left: 0; top: 8px; height: 14px; background: var(--both); }
.goal { background: var(--press); }
td.num { padding-left: var(--s2); white-space: nowrap; }
</style>
