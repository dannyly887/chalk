<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  discardActive, exercise, exerciseName, finishActive, gym, gymHas, nextRoutine, notBackedUp, save, spec, state, unit,
} from '../store'
import { exportBackup } from '../backupFile'
import { vBottomBar } from '../bottomBar'
import { ago, plural } from '../lib/format'
import { uuid } from '../lib/ids'
import { starterRoutines } from '../lib/seed'
import { hasDone, lastActivity, slots, startWorkout } from '../lib/session'
import type { Routine } from '../types'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'

const router = useRouter()
const picked = ref<string | null>(null)
const gyms = ref(false)
const selected = computed(() => state.routines.find((r) => r.id === picked.value) ?? nextRoutine.value)

const exercises = (r: Routine) => r.items.map((i) => exerciseName(i.exerciseId)).join(', ') || 'No exercises yet'
function lastDone(r: Routine) {
  const w = state.workouts.find((x) => x.routineId === r.id)
  return w ? `Last done ${ago(w.startedAt)}` : 'Not done yet'
}
const missing = (r: Routine) => r.items.filter((i) => !gymHas(exercise(i.exerciseId))).length

function start(r: Routine | null) {
  state.active = startWorkout(r, state.exercises, state.workouts, unit.value, gym.value?.id ?? null, spec.value)
  void router.push('/workout')
}
// A workout nobody has touched for hours was probably forgotten.
const forgotten = computed(() => (state.active && Date.now() - lastActivity(state.active) > 3 * 3_600_000 ? state.active : null))
const hasSets = computed(() => !!forgotten.value?.items.some((i) => i.groups.some(hasDone)))
async function close() {
  if (!hasSets.value) return discardActive()
  const done = await finishActive()
  if (done) void router.push(`/history/${done.id}`)
}
async function create() {
  const position = Math.max(-1, ...state.routines.map((x) => x.position)) + 1
  const r: Routine = { id: uuid(), name: 'New routine', items: [], position, alternateOf: null, updatedAt: 0, deleted: false }
  await save('routines', r)
  void router.push(`/routine/${r.id}`)
}
async function restore() { for (const r of starterRoutines()) await save('routines', r) }
</script>
<template>
  <main class="page">
    <header class="top">
      <h1>Train</h1>
      <button v-if="gym" class="btn line" @click="gyms = true"><Icon name="pin" />{{ gym.name }}</button>
    </header>
    <p v-if="forgotten" class="remind">
      <span>{{ forgotten.name }} is still open from {{ ago(forgotten.startedAt) }}.</span>
      <button class="link" @click="close">{{ hasSets ? 'Finish it' : 'Discard it' }}</button>
    </p>
    <ul v-if="state.routines.length" class="routines" aria-label="Routines">
      <template v-for="slot in slots(state.routines)" :key="slot[0].id">
        <li
          v-for="(r, n) in slot"
          :key="r.id"
          :class="{ on: selected?.id === r.id, turn: n > 0 }"
        >
          <button class="pick" :aria-pressed="selected?.id === r.id" @click="picked = r.id">
            <span class="name">{{ r.name }}<small v-if="nextRoutine?.id === r.id">Next up</small></span>
            <span class="muted small">
              {{ lastDone(r) }}<template v-if="n">, takes turns with {{ slot[0].name }}</template>
            </span>
            <span v-if="selected?.id === r.id" class="small">{{ exercises(r) }}</span>
            <span v-if="missing(r)" class="small error">
              {{ plural(missing(r), 'exercise needs', 'exercises need') }} gear {{ gym?.name }} doesn’t have
            </span>
          </button>
          <RouterLink class="iconbtn" :to="`/routine/${r.id}`" :aria-label="`Edit ${r.name}`"><Icon name="edit" /></RouterLink>
        </li>
      </template>
    </ul>
    <template v-else>
      <p>No routines yet. Build your own, or bring back the push, pull, legs, upper, lower split.</p>
      <button class="btn line" @click="restore">Bring back the split</button>
    </template>
    <p v-if="notBackedUp >= 5" class="remind">
      <span>{{ notBackedUp }} workouts not backed up yet. They are only on this phone.</span>
      <button class="link" @click="exportBackup">Back up</button>
    </p>
    <button class="btn line" @click="create"><Icon name="plus" />New routine</button>
  </main>
  <div v-bottom-bar class="cta">
    <template v-if="!state.active">
      <button class="btn" @click="start(null)">Empty</button>
      <button class="btn main" :disabled="!selected?.items.length" @click="start(selected)">Start {{ selected?.name ?? 'workout' }}</button>
    </template>
  </div>

  <Sheet v-if="gyms" title="Where are you training?" @close="gyms = false">
    <div class="rows">
      <button
        v-for="g in state.gyms"
        :key="g.id"
        :aria-pressed="gym?.id === g.id"
        @click="state.settings.gymId = g.id; gyms = false"
      >
        <span class="grow"><span>{{ g.name }}</span><span class="muted small">{{ g.equipment.join(', ') }}</span></span>
        <Icon v-if="gym?.id === g.id" name="check" />
      </button>
    </div>
    <RouterLink class="btn line" to="/settings">Edit gyms in Settings</RouterLink>
  </Sheet>
</template>
<style scoped>
.routines { margin: 0 calc(-1 * var(--s4)); border-bottom: 1px solid var(--line); }
li { display: flex; align-items: center; border-top: 1px solid var(--line); padding-right: var(--s2); }
/* A and B versions sit together, with no line across the pair. */
.turn { border-top-color: transparent; }
.on { background: var(--raised); box-shadow: inset 4px 0 0 var(--act); }
.pick {
  flex: 1; min-width: 0; min-height: 60px; display: grid; gap: 2px; align-content: center; text-align: left;
  padding: var(--s2) 0 var(--s2) var(--s4);
}
.pick:focus-visible { outline-offset: -3px; }
.name { font: 700 var(--t4)/1.15 var(--cond); display: flex; align-items: baseline; gap: var(--s2); }
.on .name { font-size: 28px; }
.name small { font: 600 var(--t2)/1 var(--text); color: var(--act); }
@media (prefers-color-scheme: light) {
  .name small { color: var(--ink); text-decoration: underline 3px var(--act); text-underline-offset: 4px; }
}
.remind {
  display: flex; align-items: center; gap: var(--s2); font-weight: 500; border-left: 4px solid var(--act);
  padding-left: var(--s3);
}
.remind span { flex: 1; }
</style>
