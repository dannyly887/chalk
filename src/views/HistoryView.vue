<script setup lang="ts">
import { computed } from 'vue'
import { exerciseName, lifter, state, unit } from '../store'
import { duration, plural } from '../lib/format'
import { fmt } from '../lib/units'
import { summary } from '../lib/stats'

const months = computed(() => {
  const out: { name: string; list: typeof state.workouts }[] = []
  for (const w of state.workouts) {
    const name = new Date(w.startedAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    if (out.at(-1)?.name !== name) out.push({ name, list: [] })
    out.at(-1)!.list.push(w)
  }
  return out
})
const day = (t: number) => new Date(t).getDate()
const weekday = (t: number) => new Date(t).toLocaleDateString('en-US', { weekday: 'short' })
</script>
<template>
  <main class="page">
    <header class="top"><h1>History</h1></header>
    <p v-if="!months.length" class="muted">Finished workouts show up here.</p>
    <section v-for="m in months" :key="m.name" class="stack">
      <h2>{{ m.name }}</h2>
      <div class="rows">
        <RouterLink v-for="w in m.list" :key="w.id" :to="`/history/${w.id}`">
          <span class="date"><b>{{ day(w.startedAt) }}</b>{{ weekday(w.startedAt) }}</span>
          <span class="grow">
            <span class="name">{{ w.name }}</span>
            <span class="small">{{ plural(summary(w, unit, lifter).sets, 'set') }}, {{ fmt(summary(w, unit, lifter).volume, 0) }} {{ unit }}, {{ duration((w.finishedAt ?? w.startedAt) - w.startedAt) }}</span>
            <span class="muted small clip">{{ w.items.map((i) => exerciseName(i.exerciseId)).join(', ') }}</span>
          </span>
        </RouterLink>
      </div>
    </section>
  </main>
</template>
<style scoped>
.date { width: 40px; display: grid; justify-items: center; font-size: 13px; color: var(--muted); }
.date b { font: 700 26px/1 var(--cond); color: var(--ink); }
.name { font: 700 21px/1.15 var(--cond); }
.clip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
