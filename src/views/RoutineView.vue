<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { exercise, exerciseName, gymHas, loadsFor, remove, save, state, toast, unit } from '../store'
import { vBottomBar } from '../bottomBar'
import { clock, repRange } from '../lib/format'
import { uuid } from '../lib/ids'
import { convertLoad, showWeight } from '../lib/units'
import type { Routine, RoutineItem } from '../types'
import ExercisePicker from '../components/ExercisePicker.vue'
import SwapSheet from '../components/SwapSheet.vue'
import Icon from '../components/Icon.vue'
import Segments from '../components/Segments.vue'
import Sheet from '../components/Sheet.vue'
import Stepper from '../components/Stepper.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const routine = computed(() => state.routines.find((r) => r.id === props.id))
const partner = computed(() => state.routines.find((r) => r.id === routine.value?.alternateOf || (r.alternateOf === props.id)))
const open = ref<string | null>(null)
const item = computed(() => routine.value?.items.find((i) => i.id === open.value))
const adding = ref(false)
const swapping = ref(false)
const removing = ref(false)

// Every edit saves itself, a moment after the last tap.
let timer = 0
let dirty = false
const flush = () => {
  window.clearTimeout(timer)
  if (dirty && routine.value) void save('routines', routine.value)
  dirty = false
}
watch(() => routine.value && JSON.stringify({ ...routine.value, updatedAt: 0 }), (now, before) => {
  if (!now || !before || now === before) return
  dirty = true
  window.clearTimeout(timer)
  timer = window.setTimeout(flush, 400)
})
const hide = () => { if (document.visibilityState === 'hidden') flush() }
document.addEventListener('visibilitychange', hide)
onBeforeUnmount(() => { flush(); document.removeEventListener('visibilitychange', hide) })

function add(ids: string[]) {
  adding.value = false
  for (const exerciseId of ids)
    routine.value!.items.push({ id: uuid(), exerciseId, sets: 2, repsMin: 6, repsMax: 8, weight: 0, unit: unit.value, rir: null, restSec: state.settings.restSec })
}
function move(i: RoutineItem, by: number) {
  const items = routine.value!.items
  const at = items.indexOf(i)
  if (!items[at + by]) return
  items.splice(at, 1)
  items.splice(at + by, 0, i)
}
function drop(i: RoutineItem) {
  const items = routine.value!.items
  const at = items.indexOf(i)
  open.value = null
  items.splice(at, 1)
  toast(`Removed ${exerciseName(i.exerciseId)}.`, 'Undo', () => routine.value?.items.splice(at, 0, i))
}
function swap(id: string) {
  Object.assign(item.value!, { exerciseId: id, weight: 0, unit: unit.value })
  swapping.value = false
}
function setMin(n: number) { item.value!.repsMin = n; if (item.value!.repsMax < n) item.value!.repsMax = n }
function setMax(n: number) { item.value!.repsMax = n; if (item.value!.repsMin > n) item.value!.repsMin = n }
const weight = computed({
  get: () => convertLoad(item.value!.weight, item.value!.unit, unit.value),
  set: (n) => { item.value!.weight = n; item.value!.unit = unit.value },
})
async function makeB() {
  const r = routine.value!
  const b: Routine = {
    ...JSON.parse(JSON.stringify(r)), id: uuid(), name: `${r.name.replace(/ A$/, '')} B`, position: r.position + 0.5, alternateOf: r.id, updatedAt: 0,
  }
  for (const i of b.items) i.id = uuid()
  await save('routines', b)
  void router.replace(`/routine/${b.id}`)
  toast(`Made ${b.name}. It takes turns with ${r.name}.`)
}
async function erase() {
  dirty = false
  const id = props.id
  void router.push('/')
  await remove('routines', id)
}
</script>
<template>
  <main v-if="routine" class="page">
    <header class="top">
      <RouterLink class="iconbtn" to="/" aria-label="Back to routines"><Icon name="back" /></RouterLink>
      <h1>Edit routine</h1>
    </header>
    <label class="field">Name<input
      v-model="routine.name"
      maxlength="40"
      autocomplete="off"
      @focus="routine.name === 'New routine' && ($event.target as HTMLInputElement).select()"
    /></label>
    <ul v-if="routine.items.length" class="rows">
      <li v-for="i in routine.items" :key="i.id" class="flush">
        <button @click="open = i.id">
          <span class="grow">
            <span>{{ exerciseName(i.exerciseId) }}</span>
            <span class="muted small">{{ i.sets }} × {{ repRange(i) }}<template v-if="i.weight">, {{ showWeight(i.weight, i.unit, unit) }} {{ unit }}</template>, rest {{ clock(i.restSec) }}<template v-if="exercise(i.exerciseId)?.unilateral">, left and right</template></span>
            <span v-if="!gymHas(exercise(i.exerciseId))" class="small warn">Not at this gym</span>
          </span>
          <Icon name="right" class="muted" />
        </button>
      </li>
    </ul>
    <p v-else class="muted">Add the exercises you do on this day. Weights fill in from your last session.</p>
    <p v-if="partner" class="card small">Takes turns with <RouterLink class="link" :to="`/routine/${partner.id}`">{{ partner.name }}</RouterLink>, so “next up” switches between them.</p>
    <button v-else-if="routine.items.length" class="btn line" @click="makeB"><Icon name="swap" />Make a B version</button>
    <button class="btn line danger" @click="removing = true"><Icon name="trash" />Delete routine</button>
  </main>
  <main v-else class="page"><h1>Routine not found</h1><RouterLink class="btn" to="/">Back to routines</RouterLink></main>
  <div v-if="routine" v-bottom-bar class="cta"><button class="btn main" @click="adding = true"><Icon name="plus" />Add exercises</button></div>

  <Sheet v-if="item && !swapping" :title="exerciseName(item.exerciseId)" @close="open = null">
    <div class="pair">
      <Stepper
        v-model="item.sets"
        label="sets"
        whole
        :min="1"
        :max="20"
      />
      <Stepper
        v-model="weight"
        :label="unit"
        name="Target weight"
        :loads="loadsFor(exercise(item.exerciseId))"
      />
      <Stepper
        :model-value="item.repsMin"
        label="reps, low"
        whole
        :min="1"
        :max="100"
        @update:model-value="setMin"
      />
      <Stepper
        :model-value="item.repsMax"
        label="reps, high"
        whole
        :min="1"
        :max="100"
        @update:model-value="setMax"
      />
    </div>
    <Stepper
      v-model="item.restSec"
      label="sec rest"
      name="Rest in seconds"
      whole
      :step="15"
      :max="900"
    />
    <div class="field">
      Reps to keep in reserve
      <Segments v-model="item.rir" label="Reps to keep in reserve" :options="[{ value: null, label: 'Off' }, ...[0, 1, 2, 3].map((n) => ({ value: n, label: String(n) }))]" />
    </div>
    <div class="pair">
      <button class="btn" :disabled="routine?.items[0] === item" @click="move(item, -1)"><Icon name="up" />Earlier</button>
      <button class="btn" :disabled="routine?.items.at(-1) === item" @click="move(item, 1)"><Icon name="dn" />Later</button>
      <button class="btn" @click="swapping = true"><Icon name="swap" />Swap</button>
      <button class="btn danger" @click="drop(item)"><Icon name="trash" />Remove</button>
    </div>
  </Sheet>
  <SwapSheet
    v-if="item && swapping"
    :exercise-id="item.exerciseId"
    :original="item.exerciseId"
    :can-keep="false"
    @close="swapping = false"
    @pick="swap"
  />
  <ExercisePicker
    v-if="adding"
    title="Add exercises"
    multi
    @close="adding = false"
    @pick="add"
  />
  <Sheet v-if="removing" :title="`Delete ${routine?.name}?`" @close="removing = false">
    <p>Workouts you logged with it stay in your history{{ partner && !routine?.alternateOf ? `, and ${partner.name} stays as its own day` : '' }}.</p>
    <button class="btn danger" @click="erase">Delete routine</button>
    <button class="btn line" @click="removing = false">Keep it</button>
  </Sheet>
</template>
<style scoped>
.flush { padding: 0 !important; }
.flush > button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 60px; padding: 8px 14px; text-align: left; }
.warn { color: var(--danger); }
.link { font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
</style>
