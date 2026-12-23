<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { exercise, exerciseName, lifter, loadsFor, remove, save, state, toast, unit } from '../store'
import { duration, load, longDate, plural, setNote } from '../lib/format'
import { fmt } from '../lib/units'
import { reform, toPlain, toStack } from '../lib/stack'
import { summary } from '../lib/stats'
import type { SetEntry, SetGroup, StackSetup, Workout, WorkoutItem } from '../types'
import Icon from '../components/Icon.vue'
import SetEditor from '../components/SetEditor.vue'
import Sheet from '../components/Sheet.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const w = computed(() => state.workouts.find((x) => x.id === props.id))
const total = computed(() => (w.value ? summary(w.value, unit.value, lifter) : { sets: 0, volume: 0 }))
const at = computed(() => state.gyms.find((g) => g.id === w.value?.gymId))

const editing = ref<{ item: WorkoutItem; group: SetGroup; entry: SetEntry } | null>(null)
const draft = ref<SetEntry | null>(null)
const ex = computed(() => (editing.value ? exercise(editing.value.item.exerciseId) : undefined))
function edit(item: WorkoutItem, group: SetGroup, entry: SetEntry) {
  editing.value = { item, group, entry }
  draft.value = JSON.parse(JSON.stringify(entry))
}
function setMode(setup: StackSetup | null) {
  const e = draft.value
  const stack = at.value?.stack
  if (e && stack) reform(e, setup ? toStack(e.weight, e.unit, setup, stack) : toPlain(e, unit.value))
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
    <header class="top">
      <RouterLink class="iconbtn" to="/history" aria-label="Back to history"><Icon name="back" /></RouterLink>
      <h1>{{ w.name }}</h1>
    </header>
    <p>
      {{ longDate(w.startedAt) }}<template v-if="at">, {{ at.name }}</template>.
      {{ plural(total.sets, 'set') }}, {{ fmt(total.volume, 0) }} {{ unit }}, {{ duration((w.finishedAt ?? w.startedAt) - w.startedAt) }}.
    </p>
    <section v-for="i in w.items" :key="i.id">
      <h2>
        <RouterLink class="head" :to="`/exercise/${i.exerciseId}`">
          <span class="grow">{{ exerciseName(i.exerciseId) }}</span><Icon name="chart" class="muted" />
        </RouterLink>
      </h2>
      <p v-if="i.swappedFrom" class="muted small">Instead of {{ exerciseName(i.swappedFrom) }}</p>
      <ol class="rows">
        <li v-for="g in i.groups" :key="g.id">
          <button
            v-for="e in g.entries"
            :key="e.side"
            :aria-label="`Edit ${e.side === 'both' ? '' : e.side} ${load(e, unit, exercise(i.exerciseId))} times ${e.reps}`"
            @click="edit(i, g, e)"
          >
            <i v-if="e.side !== 'both'" :class="e.side">{{ e.side === 'left' ? 'L' : 'R' }}</i>
            <span class="num">{{ load(e, unit, exercise(i.exerciseId)) }} × {{ e.reps }}</span>
            <small>{{ [KIND[g.kind], setNote(e)].filter(Boolean).join(', ') }}</small>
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
    <button class="btn line danger" @click="removing = true"><Icon name="trash" />Delete workout</button>
  </main>
  <main v-else class="page">
    <h1>Workout not found</h1>
    <RouterLink class="btn" to="/history">Back to history</RouterLink>
  </main>

  <Sheet v-if="editing && draft" :title="exerciseName(editing.item.exerciseId)" @close="editing = null">
    <SetEditor
      :entry="draft"
      :exercise="ex"
      :spec="at?.stack ?? null"
      :loads="loadsFor(ex, at)"
      ask-rir
      @load="Object.assign(draft, $event)"
      @mode="setMode"
      @reps="draft.reps = $event"
      @rir="draft.rir = $event"
    />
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
.head { display: flex; align-items: center; min-height: var(--tap); }
li { padding: 0; min-height: 0; gap: 0; }
li button { flex: 1; min-height: var(--tap); display: flex; align-items: center; gap: var(--s2); padding: 0 var(--s4); font: 600 var(--t4)/1 var(--cond); }
li button + button { border-left: 1px solid var(--line); }
small { font: 500 var(--t2)/1 var(--text); color: var(--muted); }
i { font-style: normal; }
.left { color: var(--left); }
.right { color: var(--right); }
</style>
