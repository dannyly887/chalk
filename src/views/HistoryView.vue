<script setup lang="ts">
import { computed, ref } from 'vue'
import { exerciseName, lifter, state, unit } from '../store'
import { duration, plural } from '../lib/format'
import { summary } from '../lib/stats'
import type { Workout } from '../types'
import Icon from '../components/Icon.vue'

const shown = ref(3)
const months = computed(() => {
  const out: { name: string; list: Workout[] }[] = []
  for (const w of state.workouts) {
    const name = new Date(w.startedAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    if (out.at(-1)?.name === name) out.at(-1)?.list.push(w)
    else out.push({ name, list: [w] })
  }
  return out
})
const day = (t: number) => new Date(t).getDate()
const weekday = (t: number) => new Date(t).toLocaleDateString('en-US', { weekday: 'short' })
const facts = (w: Workout) =>
  `${plural(summary(w, unit.value, lifter).sets, 'set')}, ${duration((w.finishedAt ?? w.startedAt) - w.startedAt)}`
</script>
<template>
  <main class="page">
    <header class="top"><h1>History</h1></header>
    <p v-if="!months.length" class="muted">Finished workouts show up here.</p>
    <template v-for="m in months.slice(0, shown)" :key="m.name">
      <h2>{{ m.name }}</h2>
      <div class="rows">
        <RouterLink v-for="w in m.list" :key="w.id" :to="`/history/${w.id}`">
          <span class="date"><b>{{ day(w.startedAt) }}</b>{{ weekday(w.startedAt) }}</span>
          <span class="grow">
            <span class="name">{{ w.name }}</span>
            <span class="small">{{ facts(w) }}</span>
            <span class="muted small clip">{{ w.items.map((i) => exerciseName(i.exerciseId)).join(', ') }}</span>
          </span>
          <Icon name="right" class="muted" />
        </RouterLink>
      </div>
    </template>
    <button v-if="months.length > shown" class="btn line" @click="shown += 6">Show older workouts</button>
  </main>
</template>
<style scoped>
.date { width: 40px; flex: none; display: grid; justify-items: center; font-size: var(--t2); color: var(--muted); align-self: start; }
.date b { font: 600 var(--t5)/1.2 var(--text); color: var(--ink); }
.name { font: 600 var(--t4)/1.15 var(--text); }
</style>
