<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { lifter, state, unit } from '../store'
import { ago, groupText, load, shortDate } from '../lib/format'
import { fmt } from '../lib/units'
import { liftsBody, recordsFor } from '../lib/stats'
import type { Exercise, Side } from '../types'

/** `brief` is for a glance mid-workout: the last few sessions, and nothing that leads away. */
const props = defineProps<{ exercise: Exercise; brief?: boolean }>()
const NAME: Record<Side, string> = { both: 'Both sides', left: 'Left', right: 'Right' }
const KIND = { work: '', failure: ' (failure)', drop: ' (drop)', warmup: ' (warm-up)' }

const records = computed(() => recordsFor(props.exercise.id, state.workouts, unit.value, lifter))
const sessions = computed(() => state.workouts.flatMap((w) => {
  const groups = w.items.filter((i) => i.exerciseId === props.exercise.id).flatMap((i) => i.groups)
  return groups.length ? [{ w, groups }] : []
}))
const shown = ref(props.brief ? 5 : 20)
</script>
<template>
  <p v-if="!sessions.length" class="muted">Log this exercise once to see your sessions and records.</p>
  <template v-else>
    <h2>{{ brief ? 'Last sessions' : 'Every session' }}</h2>
    <div class="rows">
      <component
        :is="brief ? 'div' : RouterLink"
        v-for="s in sessions.slice(0, shown)"
        :key="s.w.id"
        :to="brief ? undefined : `/history/${s.w.id}`"
      >
        <span class="when">{{ brief ? ago(s.w.startedAt) : shortDate(s.w.startedAt) }}</span>
        <span class="grow num">
          <span v-for="g in s.groups" :key="g.id" :class="{ muted: g.kind === 'warmup' }">
            {{ groupText(g, unit, exercise) }}{{ KIND[g.kind] }}
          </span>
        </span>
      </component>
    </div>
    <button v-if="!brief && sessions.length > shown" class="btn line" @click="shown += 50">Show older sessions</button>

    <h2>Records</h2>
    <p v-if="liftsBody(exercise)" class="muted small">
      <template v-if="state.bodyweights.length">Estimated max and volume include your body weight.</template>
      <template v-else><RouterLink class="link" to="/body">Log your body weight</RouterLink> to see an estimated max.</template>
    </p>
    <section v-for="s in records" :key="s.side">
      <h3 v-if="s.side !== 'both' || records.length > 1" class="side">
        <i :style="{ background: `var(--${s.side})` }" />{{ NAME[s.side] }}
      </h3>
      <dl class="rows">
        <div v-for="r in s.records" :key="r.label">
          <dt class="grow">
            <span>{{ r.label }}</span>
            <span class="muted small">
              {{ shortDate(r.at) }}<template v-if="r.set">, {{ load(r.set, unit, exercise) }} × {{ r.set.reps }}</template>
            </span>
          </dt>
          <dd class="num">{{ fmt(r.value, 1) }} <small>{{ r.label === 'Most reps' ? 'reps' : unit }}</small></dd>
        </div>
      </dl>
    </section>
  </template>
</template>
<style scoped>
.when { width: 92px; flex: none; align-self: start; color: var(--muted); font-size: var(--t2); line-height: 23px; }
.side { display: flex; align-items: center; gap: var(--s2); margin-bottom: var(--s2); }
.side i { width: 12px; height: 12px; border-radius: 50%; }
dd { font: 600 var(--t5)/1.2 var(--text); }
dd small { font: 500 var(--t2)/1 var(--text); color: var(--muted); }
</style>
