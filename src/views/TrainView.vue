<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { discardActive, exercise, exerciseName, finishActive, gym, gymHas, nextRoutine, notBackedUp, save, spec, state, unit } from '../store'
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
const ordered = computed(() => slots(state.routines).flat())

const lastDone = (r: Routine) => state.workouts.find((w) => w.routineId === r.id)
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
  const r: Routine = { id: uuid(), name: 'New routine', items: [], position: Math.max(-1, ...state.routines.map((x) => x.position)) + 1, alternateOf: null, updatedAt: 0, deleted: false }
  await save('routines', r)
  void router.push(`/routine/${r.id}`)
}
async function restore() { for (const r of starterRoutines()) await save('routines', r) }
</script>
<template>
  <main class="page">
    <header class="top">
      <h1>Train</h1>
      <button v-if="gym" class="chip" @click="gyms = true"><Icon name="pin" />{{ gym.name }}</button>
    </header>
    <p v-if="forgotten" class="remind"><span>{{ forgotten.name }} is still open from {{ ago(forgotten.startedAt) }}.</span><button @click="close">{{ hasSets ? 'Finish it' : 'Discard it' }}</button></p>
    <ul v-if="ordered.length" class="stack routines" aria-label="Routines">
      <li
        v-for="r in ordered"
        :key="r.id"
        class="routine"
        :class="{ on: selected?.id === r.id }"
      >
        <button class="routine-pick" :aria-pressed="selected?.id === r.id" @click="picked = r.id">
          <span class="routine-name">{{ r.name }}<small v-if="nextRoutine?.id === r.id">Next up</small></span>
          <span class="muted small clip">{{ r.items.map((i) => exerciseName(i.exerciseId)).join(', ') || 'No exercises yet' }}</span>
          <span class="small">{{ plural(r.items.length, 'exercise') }}, {{ lastDone(r) ? `last done ${ago(lastDone(r)!.startedAt)}` : 'not done yet' }}</span>
          <span v-if="missing(r)" class="small warn">{{ plural(missing(r), 'exercise needs', 'exercises need') }} gear {{ gym?.name }} doesn’t have</span>
        </button>
        <RouterLink class="iconbtn" :to="`/routine/${r.id}`" :aria-label="`Edit ${r.name}`"><Icon name="edit" /></RouterLink>
      </li>
    </ul>
    <div v-else class="card stack">
      <h2>No routines yet</h2>
      <p>Build your own, or bring back the push, pull, legs, upper, lower split.</p>
      <button class="btn line" @click="restore">Bring back the split</button>
    </div>
    <p v-if="notBackedUp >= 5" class="remind"><span>{{ notBackedUp }} workouts not backed up yet. They are only on this phone.</span><button @click="exportBackup">Back up</button></p>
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
.routine { display: flex; align-items: center; background: var(--surface); border-radius: var(--r); box-shadow: inset 0 0 0 2px transparent; padding-right: 4px; }
.routine.on { box-shadow: inset 0 0 0 3px var(--act); }
.routine-pick { flex: 1; min-width: 0; display: grid; gap: 2px; text-align: left; padding: 14px 4px 14px 16px; }
.routine-name { font: 700 26px/1.1 var(--cond); display: flex; align-items: center; gap: 8px; }
.routine-name small { font: 600 13px/1 Barlow, sans-serif; background: var(--act); color: var(--act-ink); border-radius: 6px; padding: 4px 7px; }
.clip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.warn { color: var(--danger); }
.remind { display: flex; align-items: center; gap: 8px; font-weight: 500; } .remind span { flex: 1; }
.remind button { min-height: 48px; padding: 0 12px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
.cta:empty { padding: 0; }
</style>
