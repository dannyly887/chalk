<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { exercise, exerciseName, lifter, loadsFor, remove, save, state, toast, unit } from '../store'
import { duration, load, longDate, plural } from '../lib/format'
import { fmt } from '../lib/units'
import { reform, stackLoad, toPlain, toStack, usesStack } from '../lib/stack'
import { dumbbells, summary } from '../lib/stats'
import type { Load, SetEntry, SetGroup, StackUse, Workout, WorkoutItem } from '../types'
import Icon from '../components/Icon.vue'
import PinControls from '../components/PinControls.vue'
import Segments from '../components/Segments.vue'
import Sheet from '../components/Sheet.vue'
import Stepper from '../components/Stepper.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const w = computed(() => state.workouts.find((x) => x.id === props.id))
const total = computed(() => (w.value ? summary(w.value, unit.value, lifter) : { sets: 0, volume: 0 }))
const at = computed(() => state.gyms.find((g) => g.id === w.value?.gymId))

const editing = ref<{ item: WorkoutItem; group: SetGroup; entry: SetEntry } | null>(null)
const draft = ref<SetEntry | null>(null)
const ex = computed(() => (editing.value ? exercise(editing.value.item.exerciseId) : undefined))
const spec = computed(() => (usesStack(ex.value) ? at.value?.stack ?? null : null))
function edit(item: WorkoutItem, group: SetGroup, entry: SetEntry) {
  editing.value = { item, group, entry }
  draft.value = JSON.parse(JSON.stringify(entry))
}
const put = (l: Load) => { Object.assign(draft.value!, l) }
const weight = computed({
  get: () => toPlain(draft.value!, unit.value).weight,
  set: (n) => put({ weight: n, unit: unit.value, stack: null }),
})
const setPin = (part: Partial<StackUse>) => put(stackLoad({ ...draft.value!.stack!, ...part }, spec.value!))
const byPlate = (on: boolean) => {
  if (on === !!draft.value!.stack) return
  reform(draft.value!, on ? toStack(draft.value!.weight, draft.value!.unit, { ratio: 2, handles: ex.value?.equipment === 'smith' ? 2 : 1 }, spec.value!) : toPlain(draft.value!, unit.value))
}
function apply() {
  Object.assign(editing.value!.entry, draft.value)
  editing.value = null
  void save('workouts', w.value!)
}
const removing = ref(false)
async function erase(id: string) {
  await router.replace('/history')
  await remove('workouts', id)
}
function dropEntry() {
  const { item, group, entry } = editing.value!
  const before: Workout = JSON.parse(JSON.stringify(w.value))
  editing.value = null
  group.entries = group.entries.filter((e) => e !== entry)
  item.groups = item.groups.filter((g) => g.entries.length)
  w.value!.items = w.value!.items.filter((i) => i.groups.length)
  if (w.value!.items.length) void save('workouts', w.value!)
  else void erase(before.id)
  toast(w.value!.items.length ? 'Set removed.' : 'That was the only set, so the workout was deleted.', 'Undo', () => void save('workouts', before))
}
const KIND = { work: '', warmup: 'Warm-up', drop: 'Drop', failure: 'Failure' }
</script>
<template>
  <main v-if="w" class="page">
    <header class="top"><RouterLink class="iconbtn" to="/history" aria-label="Back to history"><Icon name="back" /></RouterLink><h1>{{ w.name }}</h1></header>
    <p>{{ longDate(w.startedAt) }}<template v-if="at">, {{ at.name }}</template>. {{ plural(total.sets, 'set') }}, {{ fmt(total.volume, 0) }} {{ unit }}, {{ duration((w.finishedAt ?? w.startedAt) - w.startedAt) }}.</p>
    <section v-for="i in w.items" :key="i.id" class="card">
      <RouterLink class="head" :to="`/exercise/${i.exerciseId}`"><h3>{{ exerciseName(i.exerciseId) }}</h3><Icon name="right" class="muted" /></RouterLink>
      <p v-if="i.swappedFrom" class="muted small">Instead of {{ exerciseName(i.swappedFrom) }}</p>
      <ol>
        <li v-for="g in i.groups" :key="g.id">
          <button
            v-for="e in g.entries"
            :key="e.side"
            :aria-label="`Edit ${e.side === 'both' ? '' : e.side} ${load(e, unit, exercise(i.exerciseId))} times ${e.reps}`"
            @click="edit(i, g, e)"
          >
            <i v-if="e.side !== 'both'">{{ e.side === 'left' ? 'L' : 'R' }}</i>
            <span class="num">{{ load(e, unit, exercise(i.exerciseId)) }} × {{ e.reps }}</span>
            <small>{{ [KIND[g.kind], e.stack && `#${e.stack.plates}${e.stack.addon ? '+' : ''}`, e.rir !== null && `RIR ${e.rir}${e.rir === 4 ? '+' : ''}`].filter(Boolean).join(', ') }}</small>
          </button>
        </li>
      </ol>
    </section>
    <label class="field">Workout note<textarea
      v-model="w.note"
      rows="2"
      maxlength="1000"
      @change="save('workouts', w)"
    /></label>
    <button class="btn line danger" @click="removing = true"><Icon name="trash" />Delete workout</button>
  </main>
  <main v-else class="page"><h1>Workout not found</h1><RouterLink class="btn" to="/history">Back to history</RouterLink></main>

  <Sheet v-if="editing && draft" :title="exerciseName(editing.item.exerciseId)" @close="editing = null">
    <PinControls
      v-if="spec"
      :pin="draft.stack"
      :spec="spec"
      :smith="ex?.equipment === 'smith'"
      @mode="byPlate"
      @change="setPin"
    />
    <div class="pair">
      <Stepper
        v-if="spec && draft.stack"
        :model-value="draft.stack.plates"
        :label="`= ${load(draft, unit, ex)} ${unit}`"
        name="Plate number"
        whole
        :min="1"
        :max="spec.plates"
        @update:model-value="setPin({ plates: $event })"
      />
      <Stepper
        v-else
        v-model="weight"
        :label="dumbbells(ex, draft.side) === 2 ? `${unit} each` : unit"
        name="Weight"
        :loads="loadsFor(ex, at)"
      />
      <Stepper
        v-model="draft.reps"
        label="reps"
        name="Reps"
        whole
        :min="1"
        :max="200"
      />
    </div>
    <div class="field">
      Reps in reserve
      <Segments v-model="draft.rir" label="Reps in reserve" :options="[{ value: null, label: 'None' }, ...[0, 1, 2, 3, 4].map((n) => ({ value: n, label: n === 4 ? '4+' : String(n) }))]" />
    </div>
    <button class="btn main" @click="apply">Save set</button>
    <button class="btn line danger" @click="dropEntry">Remove set</button>
  </Sheet>
  <Sheet v-if="removing" title="Delete this workout?" @close="removing = false">
    <p>Its sets stop counting toward your records and charts.</p>
    <button class="btn danger" @click="erase(id)">Delete workout</button>
    <button class="btn line" @click="removing = false">Keep it</button>
  </Sheet>
</template>
<style scoped>
.head { display: flex; align-items: center; min-height: 32px; } .head h3 { flex: 1; }
ol { display: grid; margin-top: 4px; }
li { display: flex; gap: 8px; }
li + li { border-top: 1px solid var(--line); }
li button { flex: 1; min-height: 46px; display: flex; align-items: center; gap: 8px; text-align: left; font: 600 20px/1 var(--cond); }
small { font: 500 13px/1 Barlow, sans-serif; color: var(--muted); }
i { font-style: normal; color: var(--muted); }
</style>
