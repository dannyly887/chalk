<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { exercise, exerciseName, lifter, loadsFor, removeWithUndo, save, state, toast, unit } from '../store'
import { duration, load, longDate, plural, setNote, shortDate } from '../lib/format'
import { fmt } from '../lib/units'
import { reform, toPlain, toStack } from '../lib/stack'
import { dumbbells, summary, tallyOf, workoutChanges, workoutMarks } from '../lib/stats'
import type { SetEntry, SetGroup, StackSetup, Workout, WorkoutItem } from '../types'
import Icon from '../components/Icon.vue'
import LoadSetup from '../components/LoadSetup.vue'
import SetFields, { type Field } from '../components/SetFields.vue'
import SetPad from '../components/SetPad.vue'
import Sheet from '../components/Sheet.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const w = computed(() => state.workouts.find((x) => x.id === props.id))
const earlier = computed(() => state.workouts.filter((x) => x.startedAt < (w.value?.startedAt ?? 0)))
const marks = computed(() => (w.value ? workoutMarks(w.value, earlier.value, lifter) : new Map<SetEntry, string>()))
const since = computed(() => (w.value ? workoutChanges(w.value, earlier.value, unit.value) : []))
const changes = computed(() => new Map(since.value.map((c) => [c.item.id, c])))
const tally = computed(() => tallyOf(since.value))
const editLabel = (i: WorkoutItem, e: SetEntry) => [
  `Edit ${e.side === 'both' ? '' : e.side} ${load(e, unit.value, exercise(i.exerciseId))} times ${e.reps}`,
  marks.value.has(e) && `PR: ${marks.value.get(e)}`,
].filter(Boolean).join(', ')
const total = computed(() => (w.value ? summary(w.value, unit.value, lifter) : { sets: 0, volume: 0 }))
const at = computed(() => state.gyms.find((g) => g.id === w.value?.gymId))

const editing = ref<{ item: WorkoutItem; group: SetGroup; entry: SetEntry } | null>(null)
const draft = ref<SetEntry | null>(null)
const field = ref<Field>('reps')
const typed = ref<string | null>(null)
const ex = computed(() => (editing.value ? exercise(editing.value.item.exerciseId) : undefined))
function edit(item: WorkoutItem, group: SetGroup, entry: SetEntry) {
  editing.value = { item, group, entry }
  draft.value = JSON.parse(JSON.stringify(entry))
  field.value = 'reps'
  typed.value = null
}
function setMode(setup: StackSetup | null) {
  const e = draft.value
  const stack = at.value?.stack
  if (e && stack) reform(e, setup ? toStack(e.weight, e.unit, setup, stack) : toPlain(e, unit.value))
}
function apply() {
  if (!w.value || !editing.value) return
  Object.assign(editing.value.entry, draft.value)
  editing.value = null
  void save('workouts', w.value)
}
async function erase(workout: Workout, text: string) {
  await router.replace('/history')
  await removeWithUndo('workouts', workout, text)
}
function dropEntry() {
  const now = w.value
  if (!now || !editing.value) return
  const { item, group, entry } = editing.value
  const before: Workout = JSON.parse(JSON.stringify(now))
  editing.value = null
  group.entries = group.entries.filter((e) => e !== entry)
  item.groups = item.groups.filter((g) => g.entries.length)
  now.items = now.items.filter((i) => i.groups.length)
  if (!now.items.length) return void erase(before, 'That was the only set, so the workout was deleted.')
  void save('workouts', now)
  toast('Set removed.', 'Undo', () => void save('workouts', before))
}
const KIND = { work: '', warmup: 'Warm-up', drop: 'Drop', failure: 'Failure' }
</script>
<template>
  <main v-if="w" class="page">
    <header class="top">
      <RouterLink class="iconbtn" to="/history" aria-label="Back to history"><Icon name="back" /></RouterLink>
      <h1>{{ w.name }}</h1>
    </header>
    <p>
      {{ longDate(w.startedAt) }}<template v-if="at">, {{ at.name }}</template>.
      {{ plural(total.sets, 'set') }}, {{ fmt(total.volume, 0) }} {{ unit }}, {{ duration((w.finishedAt ?? w.startedAt) - w.startedAt) }}.
    </p>
    <p v-if="tally" class="tally">
      Since last time: {{ tally }}.
      <span v-if="marks.size" class="pr">{{ plural(marks.size, 'PR') }}</span>
    </p>
    <section v-for="i in w.items" :key="i.id">
      <h2>
        <RouterLink class="head" :to="`/exercise/${i.exerciseId}`">
          <span class="grow">{{ exerciseName(i.exerciseId) }}</span><Icon name="chart" class="muted" />
        </RouterLink>
      </h2>
      <p v-if="changes.has(i.id)" class="change" :class="{ up: changes.get(i.id)?.dir === 1 }">
        {{ changes.get(i.id)?.text }} {{ changes.get(i.id)?.dir ? 'than' : 'as' }} {{ shortDate(changes.get(i.id)?.on ?? 0) }}
      </p>
      <p v-if="i.swappedFrom" class="muted small">Instead of {{ exerciseName(i.swappedFrom) }}</p>
      <ol class="rows">
        <li v-for="g in i.groups" :key="g.id">
          <button
            v-for="e in g.entries"
            :key="e.side"
            :aria-label="editLabel(i, e)"
            @click="edit(i, g, e)"
          >
            <i v-if="e.side !== 'both'" :class="e.side">{{ e.side === 'left' ? 'L' : 'R' }}</i>
            <span class="num">{{ load(e, unit, exercise(i.exerciseId)) }} × {{ e.reps }}</span>
            <small>{{ [KIND[g.kind], setNote(e)].filter(Boolean).join(', ') }}</small>
            <span v-if="marks.has(e)" class="pr">PR</span>
          </button>
        </li>
      </ol>
    </section>
    <label class="field">
      Workout note
      <textarea
        v-model="w.note"
        rows="2"
        maxlength="1000"
        @change="save('workouts', w)"
      />
    </label>
    <button class="btn line danger" @click="erase(w, 'Workout deleted.')"><Icon name="trash" />Delete workout</button>
  </main>
  <main v-else class="page">
    <h1>Workout not found</h1>
    <RouterLink class="btn" to="/history">Back to history</RouterLink>
  </main>

  <Sheet v-if="editing && draft" :title="exerciseName(editing.item.exerciseId)" @close="editing = null">
    <div class="fields">
      <span class="muted">{{ unit }}{{ dumbbells(ex, draft.side) === 2 ? ' each' : '' }}</span><span class="muted">Reps</span>
      <SetFields
        :entry="draft"
        :exercise="ex"
        name="This set"
        :field="field"
        :draft="typed"
        @pick="field = $event"
      />
    </div>
    <LoadSetup
      :entry="draft"
      :exercise="ex"
      :spec="at?.stack ?? null"
      @load="Object.assign(draft, $event)"
      @mode="setMode"
    />
    <SetPad
      v-model:field="field"
      v-model:draft="typed"
      :entry="draft"
      :spec="at?.stack ?? null"
      :loads="loadsFor(ex, at)"
      @load="Object.assign(draft, $event)"
      @reps="draft.reps = $event"
    >
      <button class="btn main" @click="apply">Save set</button>
    </SetPad>
    <button class="btn line danger" @click="dropEntry">Remove set</button>
  </Sheet>
</template>
<style scoped>
.fields { display: grid; grid-template-columns: 1fr 1fr; gap: 0 var(--s2); text-align: center; font-size: var(--t2); }
.tally { font: 600 var(--t4)/1.2 var(--text); }
.tally .pr { font-size: var(--t3); white-space: nowrap; }
.change { font-size: var(--t2); font-weight: 600; margin: calc(-1 * var(--s2)) 0 var(--s2); }
.up { color: var(--done); }
.head { display: flex; align-items: center; min-height: var(--tap); }
li { padding: 0; min-height: 0; gap: 0; }
li button {
  flex: 1; min-height: var(--tap); display: flex; align-items: center; gap: var(--s2); padding: 0 var(--s4);
  font: 600 var(--t4)/1.2 var(--text);
}
li button + button { border-left: 1px solid var(--line); }
small { font: 500 var(--t2)/1 var(--text); color: var(--muted); }
i { font-style: normal; }
.left { color: var(--left); }
.right { color: var(--right); }
</style>
