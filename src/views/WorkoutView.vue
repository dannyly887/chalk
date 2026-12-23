<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { discardActive, exercise, exerciseName, gym, gymHas, lifter, loadsFor, save, setUnit, spec, state, toast, unit } from '../store'
import { vBottomBar } from '../bottomBar'
import { startRest, stopRest } from '../rest'
import { load, repRange } from '../lib/format'
import {
  addSet, addWarmups, buildItem, find, goalFor, hasDone, isDone, isWork, itemDone, lastSession, newTarget, nextUp, previous, setBadge,
  setLoad, setSides, swapItem, swapRoutine, useGoal, type Cursor,
} from '../lib/session'
import { reform, rigFor, toPlain, toStack } from '../lib/stack'
import { convert } from '../lib/units'
import { entriesOf, recordMarks } from '../lib/stats'
import type { Load, SetEntry, SetGroup, SetKind, Side, StackSetup, WorkoutItem } from '../types'
import ExerciseHistory from '../components/ExerciseHistory.vue'
import ExercisePicker from '../components/ExercisePicker.vue'
import Icon from '../components/Icon.vue'
import LoadSetup from '../components/LoadSetup.vue'
import RestBar from '../components/RestBar.vue'
import type { Field } from '../components/SetFields.vue'
import SetPad from '../components/SetPad.vue'
import Sheet from '../components/Sheet.vue'
import Stepper from '../components/Stepper.vue'
import SwapSheet from '../components/SwapSheet.vue'
import ExerciseListSheet from '../components/workout/ExerciseListSheet.vue'
import ExerciseStrip from '../components/workout/ExerciseStrip.vue'
import FinishSheet from '../components/workout/FinishSheet.vue'
import NoteSheet from '../components/workout/NoteSheet.vue'
import RoutineSheet from '../components/workout/RoutineSheet.vue'
import SetKindSheet from '../components/workout/SetKindSheet.vue'
import SetList from '../components/workout/SetList.vue'
import WorkoutClock from '../components/WorkoutClock.vue'

const router = useRouter()
const w = computed(() => state.active)
const cursor = ref<Cursor | null>(null)
const viewing = ref<string | null>(null)
type Panel = 'swap' | 'list' | 'more' | 'add' | 'finish' | 'kind' | 'note' | 'routine' | 'history'
const panel = ref<Panel | null>(null)
const other = computed(() => (unit.value === 'lb' ? 'kg' : 'lb'))
const kindOf = ref<string | null>(null)

if (!state.active) void router.replace('/')
else {
  cursor.value = nextUp(state.active)
  viewing.value = cursor.value?.itemId ?? state.active.items.at(-1)?.id ?? null
}

const cur = computed(() => (w.value ? find(w.value, cursor.value) : null))
const item = computed(() => cur.value?.item ?? w.value?.items.find((i) => i.id === viewing.value) ?? w.value?.items[0] ?? null)
watch(item, (i) => { viewing.value = i?.id ?? null })
const ex = computed(() => (item.value ? exercise(item.value.exerciseId) : undefined))
const loads = computed(() => loadsFor(ex.value))
const rig = computed(() => (ex.value ? rigFor(ex.value, spec.value) : null))
const allDone = computed(() => !!w.value?.items.length && !nextUp(w.value))
const last = computed(() => (item.value ? lastSession(item.value.exerciseId, state.workouts) : null))
const uni = computed(() => {
  const todo = item.value?.groups.find((g) => !hasDone(g))
  return todo ? todo.entries.length === 2 : !!ex.value?.unilateral
})
const nDone = computed(() => w.value?.items.filter(itemDone).length ?? 0)

const aim = computed(() => {
  const t = item.value?.target
  return t ? `${t.sets} × ${repRange(t)}${t.weight ? ` at ${load(t, unit.value, ex.value)} ${unit.value}` : ''}.` : ''
})
/** What this set did last time, and what to go for now. */
const was = computed(() => (cur.value ? previous(cur.value.item, cur.value.group, cur.value.entry.side, last.value?.item ?? null) : null))
const goal = computed(() => {
  const c = cur.value
  if (!c || !ex.value || c.entry.doneAt !== null) return null
  const g = goalFor(c.item, c.group, c.entry.side, last.value?.item ?? null, ex.value, loads.value, unit.value, rig.value)
  if (!g) return null
  const above = convert(c.entry.weight, c.entry.unit, unit.value) - convert(g.load.weight, g.load.unit, unit.value)
  // At a weight you picked yourself, last time's reps say nothing.
  if (!g.heavier && Math.abs(above) > 0.2) return null
  const met = above > -0.2 && c.entry.reps >= g.reps
  const pin = g.load.stack ? `plate ${g.load.stack.plates}, ` : ''
  const text = g.heavier ? `Go up to ${pin}${load(g.load, unit.value, ex.value)} × ${g.reps}` : `Go for ${g.reps}`
  return { ...g, met, text: !g.heavier && g.reps === was.value?.reps ? `Get ${g.reps} again` : text }
})

const needsWeight = computed(() => cur.value?.entry.weight === 0 && ex.value?.equipment !== 'bodyweight' && ex.value?.equipment !== 'band')
/** Which number the pad changes, and what has been typed so far. */
const field = ref<Field>('reps')
const draft = ref<string | null>(null)
// Reps change most often. The weight comes first when there is none from last time.
watch(cursor, () => {
  const fresh = !last.value && !item.value?.groups.some(hasDone) && ex.value?.equipment !== 'bodyweight'
  field.value = needsWeight.value || fresh ? 'weight' : 'reps'
  draft.value = null
}, { flush: 'sync', immediate: true })

function select(i: WorkoutItem, g: SetGroup, side: Side) { cursor.value = { itemId: i.id, groupId: g.id, side } }
function jump(i: WorkoutItem) {
  const g = i.groups.find((x) => !isDone(x))
  const e = g?.entries.find((x) => x.doneAt === null)
  if (g && e) select(i, g, e.side)
  else { cursor.value = null; viewing.value = i.id }
  panel.value = null
}
const resume = (from?: string | null) => {
  if (!w.value) return
  cursor.value = nextUp(w.value, from ?? item.value?.id)
}

const setName = computed(() => {
  if (!cur.value) return ''
  const { group } = cur.value
  if (group.kind === 'warmup') return 'warm-up'
  if (group.kind === 'drop') return 'drop set'
  return `set ${cur.value.item.groups.filter(isWork).indexOf(group) + 1}`
})

const past = computed(() => entriesOf(item.value?.exerciseId ?? '', state.workouts).map((l) => l.entry))
const marks = computed(() =>
  (w.value && item.value ? recordMarks(item.value.exerciseId, w.value, past.value, lifter) : new Map<SetEntry, string>()))

let loggedAt = 0
/** The last tap on Log. Undo stays on offer until the next one. */
const lastLog = ref<{ groupId: string; at: number; old: SetEntry[]; from: Cursor | null; text: string; record?: string } | null>(null)
/** The sets that tap filled in, or none if they have been changed or removed since. */
const undoable = computed(() => {
  const l = lastLog.value
  const group = w.value?.items.flatMap((i) => i.groups).find((g) => g.id === l?.groupId)
  return group?.entries.filter((e) => e.doneAt === l?.at) ?? []
})
function undoLog() {
  const l = lastLog.value
  if (!l) return
  for (const e of undoable.value) Object.assign(e, l.old.find((o) => o.side === e.side))
  cursor.value = l.from
  lastLog.value = null
  stopRest()
}
function log(both = false) {
  // The next set takes this button's place at once, so a double tap would log that too.
  if (Date.now() - loggedAt < 500) return
  const c = cur.value
  if (!c || !w.value || c.entry.doneAt !== null) return
  if (needsWeight.value) {
    field.value = 'weight'
    return toast('Enter a weight first.')
  }
  loggedAt = Date.now()
  const { item: i, group, entry } = c
  const from = cursor.value
  const targets = both ? group.entries.filter((e) => e.doneAt === null) : [entry]
  const old = targets.map((e) => ({ ...e }))
  for (const e of targets) {
    const { weight, unit: enteredIn, stack, reps } = entry
    Object.assign(e, { weight, unit: enteredIn, stack: stack && { ...stack }, reps, doneAt: loggedAt })
  }
  const record = targets.map((e) => marks.value.get(e)).find(Boolean)

  // Rest starts when the set is complete: after both sides, and not when a drop set follows.
  const complete = isDone(group)
  const dropNext = complete && i.groups[i.groups.indexOf(group) + 1]?.kind === 'drop'
  startRest(dropNext || (!complete && !state.settings.restBetweenSides) ? 0 : i.restSec)

  cursor.value = nextUp(w.value, i.id)
  if (!cursor.value) viewing.value = i.id
  const what = `${load(entry, unit.value, ex.value)} × ${entry.reps}`
  const next = cursor.value && find(w.value, cursor.value)?.item
  const upNext = next && next !== i ? ` Next: ${exerciseName(next.exerciseId)}.` : ''
  const text = `${record ? `${record}: ${what}.` : `Logged ${what}.`}${upNext}`
  lastLog.value = { groupId: group.id, at: loggedAt, old, from, text, record: record && `PR. ${record}: ${what}` }
}
/** The tick beside a set: logs it, or takes it back. */
function tick(g: SetGroup, e: SetEntry) {
  if (!item.value) return
  select(item.value, g, e.side)
  if (e.doneAt === null) return log()
  e.doneAt = null
  stopRest()
}

function extra(kind: 'work' | 'warmup') {
  if (!item.value) return
  if (kind === 'work') addSet(item.value, uni.value, unit.value, rig.value)
  else addWarmups(item.value, uni.value, unit.value, loads.value, rig.value)
  jump(item.value)
}
const kindGroup = computed(() => item.value?.groups.find((g) => g.id === kindOf.value))
function setKind(kind: SetKind) {
  if (kindGroup.value) kindGroup.value.kind = kind
  panel.value = null
}
function dropSet() {
  const i = item.value
  const g = kindGroup.value
  panel.value = null
  if (!i || !g) return
  const at = i.groups.indexOf(g)
  const from = cursor.value
  i.groups.splice(at, 1)
  resume(i.id)
  toast('Set removed.', 'Undo', () => { i.groups.splice(at, 0, g); cursor.value = from })
}

function toggleSides() {
  if (!item.value || !ex.value) return
  const to = !uni.value
  setSides(item.value, to)
  void save('exercises', { ...ex.value, unilateral: to })
  resume(item.value.id)
  toast(to ? 'Logging left and right separately. Saved for next time.' : 'Logging both sides together. Saved for next time.')
}

function swap(id: string, always: boolean) {
  const i = item.value
  const to = exercise(id)
  panel.value = null
  if (!w.value || !i || !to) return
  const { routineId } = w.value
  const from = cursor.value
  const items = JSON.stringify(w.value.items)
  const original = i.swappedFrom ?? i.exerciseId
  const routine = state.routines.find((r) => r.id === routineId)
  const slot = always ? routine?.items.find((x) => x.exerciseId === original || x.exerciseId === i.exerciseId) : undefined
  const slotWas = slot && { ...slot }
  const fresh = swapItem(w.value, i.id, to, state.workouts, unit.value, spec.value)
  if (slot && routine) { Object.assign(slot, { exerciseId: id, weight: 0, unit: unit.value }); void save('routines', routine) }
  const shown = fresh && w.value.items.find((x) => x.id === fresh.id)
  if (shown) jump(shown)
  toast(`Swapped in ${to.name}${slot && routine ? ` in ${routine.name} from now on` : ''}.`, 'Undo', () => {
    if (!w.value) return
    w.value.items = JSON.parse(items)
    cursor.value = from
    if (slot && routine) { Object.assign(slot, slotWas); void save('routines', routine) }
  })
}
function changeRoutine(id: string) {
  const r = state.routines.find((x) => x.id === id)
  panel.value = null
  if (!w.value || !r) return
  const was = JSON.stringify(w.value)
  const from = cursor.value
  swapRoutine(w.value, r, state.exercises, state.workouts, unit.value, spec.value)
  resume(w.value.items.at(-1)?.id)
  const first = nextUp(w.value)
  if (first) cursor.value = first
  toast(`Switched to ${r.name}.`, 'Undo', () => { state.active = JSON.parse(was); cursor.value = from })
}
function add(ids: string[]) {
  panel.value = null
  if (!w.value) return
  let first: WorkoutItem | undefined
  for (const id of ids) {
    const e = exercise(id)
    if (!e) continue
    w.value.items.push(buildItem(e, newTarget(unit.value), state.settings.restSec, state.workouts, unit.value, null, spec.value))
    first ??= w.value.items.at(-1)
  }
  if (first && !item.value?.groups.some((g) => hasDone(g) && !isDone(g))) jump(first)
}
function move(from: number, to: number) {
  const items = w.value?.items
  if (items?.[from] && items[to]) items.splice(to, 0, ...items.splice(from, 1))
}
/** Puts this exercise at the end of the workout and goes on to the next one. */
function later() {
  const i = item.value
  if (!w.value || !i) return
  const at = w.value.items.indexOf(i)
  const end = w.value.items.length - 1
  const from = cursor.value
  move(at, end)
  resume(w.value.items[at].id)
  toast(`${exerciseName(i.exerciseId)} moved to the end.`, 'Undo', () => { move(end, at); cursor.value = from })
}
function removeItem() {
  const i = item.value
  panel.value = null
  if (!w.value || !i) return
  const at = w.value.items.indexOf(i)
  const from = cursor.value
  w.value.items.splice(at, 1)
  resume(w.value.items[Math.min(at, w.value.items.length - 1)]?.id)
  toast(`Removed ${exerciseName(i.exerciseId)}.`, 'Undo', () => { w.value?.items.splice(at, 0, i); cursor.value = from })
}

async function discard() {
  await router.replace('/')
  stopRest()
  discardActive()
}

let following: SetEntry[] = []
function apply(l: Load) {
  const c = cur.value
  if (c) following = setLoad(c.item, c.group, c.entry, l, (draft.value?.length ?? 0) > 1 ? following : undefined)
}
// How the weight is entered is remembered for the exercise. The numbers come from the last session.
const keepSetup = (stack: StackSetup | null) => { if (ex.value) void save('exercises', { ...ex.value, stack }) }
function setMode(setup: StackSetup | null) {
  const c = cur.value
  const stack = spec.value
  if (!c || !stack) return
  // It applies to every set still to do, so the exercise doesn't end up mixed.
  for (const g of c.item.groups)
    for (const e of g.entries)
      if ((e.doneAt === null || e === c.entry) && !setup === !!e.stack)
        reform(e, setup ? toStack(e.weight, e.unit, setup, stack) : toPlain(e, unit.value))
  keepSetup(setup)
}

</script>
<template>
  <template v-if="w">
    <header class="bar">
      <div class="bar-row">
        <RouterLink class="iconbtn" to="/" aria-label="Minimize workout"><Icon name="down" /></RouterLink>
        <span class="grow clip">{{ w.name }}</span>
        <WorkoutClock :since="w.startedAt" />
        <button class="link" @click="panel = 'finish'">Finish</button>
      </div>
      <ExerciseStrip
        v-if="w.items.length > 1"
        :items="w.items"
        :current="item"
        @jump="jump"
      />
      <h1 v-if="item">
        <button @click="panel = 'history'">
          {{ exerciseName(item.exerciseId) }}<Icon name="chart" /><span class="sr">history and records</span>
        </button>
      </h1>
    </header>
    <main class="page session">
      <template v-if="item">
        <div class="goal">
          <p>
            <span class="muted">{{ aim }}</span>{{ ' ' }}
            <template v-if="was">
              You got {{ was.reps }}<template v-if="was.weight"> at {{ load(was, unit, ex) }}</template> last time.
            </template>
            <template v-else-if="!last">First time. Set the weight once and it fills in next session.</template>
            <b v-if="goal?.met">{{ goal.text }}.</b>
          </p>
          <button v-if="goal && !goal.met && cur" class="link" @click="useGoal(cur.item, cur.group, cur.entry, goal); draft = null">
            {{ goal.text }}
          </button>
        </div>
        <button v-if="ex?.note" class="note" @click="panel = 'note'">{{ ex.note }}</button>
        <p v-if="!gymHas(ex)" class="flag">
          <span>{{ gym?.name }} has no {{ ex?.equipment }}.</span>
          <button class="link" @click="panel = 'swap'">Swap it</button>
        </p>
        <SetList
          :item="item"
          :exercise="ex"
          :current="cur?.entry ?? null"
          :field="field"
          :draft="draft"
          :marks="marks"
          @select="(g, e, f) => { select(item!, g, e.side); field = f }"
          @tick="tick"
          @change="kindOf = $event.id; panel = 'kind'"
        />
        <div class="pair">
          <button class="btn line" @click="extra('warmup')"><Icon name="plus" />Warm-up</button>
          <button class="btn line" @click="extra('work')"><Icon name="plus" />Set</button>
        </div>
      </template>
      <template v-else>
        <h1>No exercises yet</h1>
        <p class="muted">Add one to start logging.</p>
      </template>
    </main>

    <section v-bottom-bar class="dock" aria-label="Log a set">
      <p class="sr" role="status">{{ lastLog?.text }}</p>
      <p v-if="lastLog?.record && undoable.length" class="pr" aria-hidden="true">{{ lastLog.record }}</p>
      <RestBar v-if="state.rest">
        <button v-if="undoable.length" aria-label="Undo the last set" @click="undoLog">Undo</button>
      </RestBar>
      <div v-else-if="undoable.length" class="logged">
        <span class="grow clip">{{ lastLog?.text }}</span>
        <button class="link" aria-label="Undo the last set" @click="undoLog">Undo</button>
      </div>
      <LoadSetup
        v-if="cur"
        :entry="cur.entry"
        :exercise="ex"
        :spec="spec"
        @load="apply"
        @mode="setMode"
        @setup="keepSetup"
      />
      <SetPad
        v-if="cur"
        v-model:field="field"
        v-model:draft="draft"
        :entry="cur.entry"
        :spec="spec"
        :loads="loads"
        @load="apply"
        @reps="cur.entry.reps = $event"
      >
        <template v-if="cur.entry.doneAt === null">
          <button v-if="cur.group.entries.length > 1 && !hasDone(cur.group)" class="btn" @click="log(true)">Both same</button>
          <button class="btn main" @click="log()">Log {{ cur.entry.side === 'both' ? setName : cur.entry.side }}</button>
        </template>
        <button v-else class="btn main" @click="resume()">Done editing</button>
      </SetPad>
      <div v-else class="go">
        <button v-if="allDone" class="btn main" @click="panel = 'finish'">Finish workout</button>
        <button v-else-if="item" class="btn main" @click="resume()">Go to next set</button>
        <button v-else class="btn main" @click="panel = 'add'"><Icon name="plus" />Add exercise</button>
      </div>
      <nav class="acts" aria-label="Workout actions">
        <button :disabled="!item" @click="panel = 'swap'"><Icon name="swap" />Swap</button>
        <button
          :disabled="!item || itemDone(item) || item === w.items.at(-1)"
          aria-label="Do this exercise later"
          @click="later"
        >
          <Icon name="skip" />Later
        </button>
        <button :disabled="!item" :aria-pressed="uni" @click="toggleSides"><Icon name="sides" />L / R</button>
        <button @click="panel = 'list'"><Icon name="list" />{{ nDone }} of {{ w.items.length }}</button>
        <button @click="panel = 'more'"><Icon name="more" />More</button>
      </nav>
    </section>

    <Sheet v-if="panel === 'history' && ex" :title="ex.name" @close="panel = null">
      <ExerciseHistory :exercise="ex" brief />
      <RouterLink class="btn line" :to="`/exercise/${ex.id}`">Charts and full history</RouterLink>
    </Sheet>
    <SwapSheet
      v-if="panel === 'swap' && item"
      :exercise-id="item.exerciseId"
      :original="item.swappedFrom ?? item.exerciseId"
      :can-keep="!!w.routineId"
      @close="panel = null"
      @pick="swap"
    />
    <ExercisePicker
      v-if="panel === 'add'"
      title="Add exercises"
      multi
      @close="panel = null"
      @pick="add"
    />

    <ExerciseListSheet
      v-if="panel === 'list'"
      :items="w.items"
      :current="item"
      @close="panel = null"
      @jump="jump"
      @move="move"
      @add="panel = 'add'"
    />
    <Sheet v-if="panel === 'more'" title="More" @close="panel = null">
      <Stepper
        v-if="item"
        v-model="item.restSec"
        label="sec rest"
        :name="`Rest after ${exerciseName(item.exerciseId)}`"
        whole
        :step="15"
        :max="900"
      />
      <div class="rows">
        <button v-if="item" @click="panel = 'note'"><Icon name="note" />{{ ex?.note ? 'Edit' : 'Add' }} exercise note</button>
        <button v-if="state.routines.length" @click="panel = 'routine'"><Icon name="swap" />Switch to another routine</button>
        <button @click="setUnit(other); panel = null"><Icon name="barbell" />Show weights in {{ other }}</button>
        <button v-if="item" @click="removeItem"><Icon name="trash" />Remove {{ exerciseName(item.exerciseId) }}</button>
        <button @click="panel = 'finish'"><Icon name="check" /><span class="grow">Finish workout</span></button>
      </div>
    </Sheet>

    <RoutineSheet
      v-if="panel === 'routine'"
      :current="w.routineId"
      @close="panel = null"
      @pick="changeRoutine"
    />
    <SetKindSheet
      v-if="panel === 'kind' && kindGroup && item"
      :title="`Set ${setBadge(item, kindGroup)}`"
      :kind="kindGroup.kind"
      @close="panel = null"
      @pick="setKind"
      @remove="dropSet"
    />
    <NoteSheet v-if="panel === 'note' && ex" :exercise="ex" @close="panel = null" />
    <FinishSheet
      v-if="panel === 'finish'"
      :workout="w"
      :all-done="allDone"
      @close="panel = null"
      @note="w.note = $event"
      @discard="discard"
    />
  </template>
</template>
<style scoped>
.bar { flex: none; padding: var(--safe-t) var(--s4) 0; border-bottom: 1px solid var(--line); }
.bar-row { display: flex; align-items: center; gap: var(--s2); margin: 0 calc(-1 * var(--s2)) 0 calc(-1 * var(--s3)); font-weight: 600; }
.bar h1 button {
  display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: var(--tap);
  text-align: left; font: inherit;
}
.bar h1 .icon { color: var(--muted); }
.session { padding-top: var(--s1); gap: var(--s2); }
.note { text-align: left; min-height: var(--tap); color: var(--muted); }
.goal { display: flex; align-items: center; gap: var(--s1); min-height: var(--tap); margin-right: calc(-1 * var(--s2)); }
.goal p { flex: 1; }
.goal b { font-weight: 600; }
.goal .link { flex: none; max-width: 45%; text-align: right; }
.flag { display: flex; align-items: center; border-left: 4px solid var(--alert); padding-left: var(--s3); font-weight: 500; }
.flag span { flex: 1; padding: var(--s2) 0; }
.dock {
  flex: none; background: var(--bg); border-top: 1px solid var(--muted); padding: var(--s2) var(--s4) var(--safe-b);
  display: grid; gap: var(--s2);
}
.logged {
  display: flex; align-items: center; min-height: var(--tap); padding-left: var(--s3);
  background: var(--raised); border-radius: var(--r);
}
.go { display: flex; gap: var(--s2); }
.acts { display: grid; grid-template-columns: repeat(5, 1fr); margin: 0 calc(-1 * var(--s2)); }
.acts button {
  min-height: var(--tap); display: grid; justify-items: center; align-content: center; gap: 2px; font-size: var(--t1); font-weight: 500;
  color: var(--muted);
}
.acts button[aria-pressed='true'] { color: var(--ink); font-weight: 600; box-shadow: inset 0 -3px 0 var(--act); }
@media (max-height: 640px) {
  .bar { padding-bottom: 0; }
  /* The list button in the dock does the same job. */
  .bar .strip { display: none; }
  .dock { gap: var(--s1); padding-top: var(--s1); }
}
</style>
