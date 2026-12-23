<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { exercise, exerciseName, finishActive, gym, gymHas, loadsFor, save, setUnit, spec, state, toast, unit } from '../store'
import { now, startRest, stopRest } from '../rest'
import { ago, clock, groupText, load, plural, repRange } from '../lib/format'
import { fmt } from '../lib/units'
import {
  addSet, applySuggestion, buildGroups, buildItem, find, hasDone, isDone, isWork, lastSession, nextUp,
  setLoad, setSides, suggest, swapItem, swapRoutine, type Cursor,
} from '../lib/session'
import { rigFor, stackLoad, toPlain, toStack, usesStack } from '../lib/stack'
import { entriesOf, newRecord, summary } from '../lib/stats'
import type { Load, SetEntry, SetGroup, SetKind, Side, StackUse, WorkoutItem } from '../types'
import ExercisePicker from '../components/ExercisePicker.vue'
import Icon from '../components/Icon.vue'
import PinControls from '../components/PinControls.vue'
import RestBar from '../components/RestBar.vue'
import Sheet from '../components/Sheet.vue'
import Stepper from '../components/Stepper.vue'
import SwapSheet from '../components/SwapSheet.vue'

const router = useRouter()
const w = computed(() => state.active)
const cursor = ref<Cursor | null>(null)
const viewing = ref<string | null>(null)
type Panel = 'swap' | 'list' | 'more' | 'add' | 'finish' | 'kind' | 'note' | 'routine' | 'discard'
const panel = ref<Panel | null>(null)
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
const totals = computed(() => (w.value ? summary(w.value, unit.value) : { sets: 0, volume: 0 }))
const itemDone = (i: WorkoutItem) => i.groups.length > 0 && i.groups.every(isDone)
const nDone = computed(() => w.value?.items.filter(itemDone).length ?? 0)

const key = (gs: SetGroup[]) => JSON.stringify(gs.filter(isWork).map((g) => g.entries.map((e) => [e.weight, e.reps, e.stack?.plates])))
// Offered until you log a set or change the numbers yourself.
const suggestion = computed(() => {
  const i = item.value
  if (!i || !ex.value || !last.value || i.groups.some(hasDone)) return null
  const fresh = buildGroups(i.target, uni.value, last.value.item, unit.value, rig.value)
  const s = suggest(last.value.item, i.target, ex.value, loads.value, unit.value, spec.value, fresh)
  return s && key(fresh) === key(i.groups) ? s : null
})

function select(i: WorkoutItem, g: SetGroup, side: Side) { cursor.value = { itemId: i.id, groupId: g.id, side } }
function jump(i: WorkoutItem) {
  const g = i.groups.find((x) => !isDone(x))
  if (g) select(i, g, g.entries.find((e) => e.doneAt === null)!.side)
  else { cursor.value = null; viewing.value = i.id }
  panel.value = null
}
const resume = (from?: string | null) => {
  if (!w.value) return
  cursor.value = nextUp(w.value, from ?? item.value?.id)
}

const number = (i: WorkoutItem, g: SetGroup) => i.groups.filter(isWork).indexOf(g) + 1
const badge = (i: WorkoutItem, g: SetGroup) => ({ warmup: 'W', drop: 'D', failure: 'F', work: String(number(i, g)) })[g.kind]
const setName = computed(() => {
  if (!cur.value) return ''
  const { group } = cur.value
  return group.kind === 'warmup' ? 'warm-up' : group.kind === 'drop' ? 'drop set' : `set ${number(cur.value.item, group)}`
})

const weightBox = ref<InstanceType<typeof Stepper>>()
const needsWeight = computed(() => cur.value?.entry.weight === 0 && ex.value?.equipment !== 'bodyweight' && ex.value?.equipment !== 'band')
let loggedAt = 0
function log(both = false) {
  // The next set takes this button's place at once, so a double tap would log that too.
  if (Date.now() - loggedAt < 500) return
  const c = cur.value
  if (!c || !w.value || c.entry.doneAt !== null) return
  // Some phones keep the keyboard open on a tap, and a number only counts once its field is left.
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
  if (needsWeight.value) {
    toast('Enter a weight first.')
    return weightBox.value?.focus()
  }
  loggedAt = Date.now()
  const { item: i, group, entry } = c
  const from = cursor.value
  const before = entriesOf(i.exerciseId, [w.value, ...state.workouts]).map((l) => l.entry)
  const targets = both ? group.entries.filter((e) => e.doneAt === null) : [entry]
  const undo = targets.map((e) => [e, { ...e }] as [SetEntry, SetEntry])
  for (const e of targets) {
    Object.assign(e, { weight: entry.weight, unit: entry.unit, stack: entry.stack && { ...entry.stack }, reps: entry.reps, rir: entry.rir, doneAt: Date.now() })
    if (group.kind === 'failure') e.rir = 0
  }
  // Only an earlier session can be beaten. In the first one, everything would be a record.
  const known = new Set(entriesOf(i.exerciseId, state.workouts).map((l) => l.entry.side))
  const record = group.kind === 'warmup' ? null : targets.map((e) => (known.has(e.side) ? newRecord(e, before) : null)).find(Boolean)

  // Rest starts when the set is complete: after both sides, and not when a drop set follows.
  const complete = isDone(group)
  const dropNext = complete && i.groups[i.groups.indexOf(group) + 1]?.kind === 'drop'
  startRest(dropNext || (!complete && !state.settings.restBetweenSides) ? 0 : i.restSec)

  cursor.value = nextUp(w.value, i.id)
  if (!cursor.value) viewing.value = i.id
  const what = `${load(entry, unit.value, ex.value)} × ${entry.reps}`
  const upNext = cursor.value && cursor.value.itemId !== i.id ? ` Next: ${exerciseName(find(w.value, cursor.value)!.item.exerciseId)}.` : ''
  toast(`${record ? `${record}: ${what}.` : `Logged ${what}.`}${upNext}`, 'Undo', () => {
    for (const [e, old] of undo) Object.assign(e, old)
    cursor.value = from
    stopRest()
  })
}
function unlog() { if (cur.value) { cur.value.entry.doneAt = null; stopRest() } }

function extra(kind: 'work' | 'warmup') {
  if (!item.value) return
  addSet(item.value, uni.value, unit.value, loads.value, kind, rig.value)
  jump(item.value)
}
const kindGroup = computed(() => item.value?.groups.find((g) => g.id === kindOf.value))
const KINDS: { kind: SetKind; label: string; hint: string }[] = [
  { kind: 'work', label: 'Working set', hint: 'Counts toward records, volume and weekly sets' },
  { kind: 'warmup', label: 'Warm-up', hint: 'Kept out of records and totals' },
  { kind: 'drop', label: 'Drop set', hint: 'No rest before it. Counts toward volume only' },
  { kind: 'failure', label: 'To failure', hint: 'A working set with nothing left in reserve' },
]
function setKind(kind: SetKind) {
  if (kindGroup.value) {
    kindGroup.value.kind = kind
    if (kind === 'failure') for (const e of kindGroup.value.entries) if (e.doneAt !== null) e.rir = 0
  }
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
  const from = cursor.value
  const items = JSON.stringify(w.value.items)
  const original = i.swappedFrom ?? i.exerciseId
  const routine = state.routines.find((r) => r.id === w.value!.routineId)
  const slot = always ? routine?.items.find((x) => x.exerciseId === original || x.exerciseId === i.exerciseId) : undefined
  const slotWas = slot && { ...slot }
  const fresh = swapItem(w.value, i.id, to, state.workouts, unit.value, spec.value)
  if (slot && routine) { Object.assign(slot, { exerciseId: id, weight: 0, unit: unit.value }); void save('routines', routine) }
  if (fresh) jump(w.value.items.find((x) => x.id === fresh.id)!)
  toast(`Swapped in ${to.name}${slot ? ` in ${routine!.name} from now on` : ''}.`, 'Undo', () => {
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
    const target = { sets: 2, repsMin: 6, repsMax: 8, weight: 0, unit: unit.value, rir: null }
    w.value.items.push(buildItem(e, target, state.settings.restSec, state.workouts, unit.value, null, spec.value))
    first ??= w.value.items.at(-1)
  }
  if (first && !item.value?.groups.some((g) => hasDone(g) && !isDone(g))) jump(first)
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

const note = ref('')
function openNote() { note.value = ex.value?.note ?? ''; panel.value = 'note' }
function saveNote() {
  const text = note.value.trim()
  if (ex.value && text !== ex.value.note) void save('exercises', { ...ex.value, note: text })
  panel.value = null
}

const saving = ref(false)
const saveFailed = ref(false)
async function finish() {
  saving.value = true
  const done = await finishActive()
  saving.value = false
  saveFailed.value = !done
  if (!done) return
  stopRest()
  await router.replace(`/history/${done.id}`)
  toast('Workout saved.')
}
async function discard() {
  await router.replace('/')
  stopRest()
  state.active = null
}

// Toasts sit just above the dock, whatever its height.
const dock = ref<HTMLElement>()
let watcher: ResizeObserver | null = null
onMounted(() => {
  watcher = new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', `${dock.value?.offsetHeight ?? 0}px`))
  if (dock.value) watcher.observe(dock.value)
})
onBeforeUnmount(() => { watcher?.disconnect(); document.documentElement.style.removeProperty('--dock-h') })

const apply = (l: Load) => { if (cur.value) setLoad(cur.value.item, cur.value.group, cur.value.entry, l) }
const weight = computed({
  get: () => (cur.value ? toPlain(cur.value.entry, unit.value).weight : 0),
  set: (n) => apply({ weight: n, unit: unit.value, stack: null }),
})

// Weight stacks: pick a pin, and the pounds follow.
const canStack = computed(() => !!spec.value && usesStack(ex.value))
const pin = computed(() => cur.value?.entry.stack ?? null)
function setPin(part: Partial<StackUse>) {
  if (!pin.value || !spec.value) return
  const next = { ...pin.value, ...part }
  apply(stackLoad(next, spec.value))
  // The setup is remembered for this exercise. The pin itself comes from the last session.
  if (ex.value && (part.ratio || part.handles)) void save('exercises', { ...ex.value, stack: { ratio: next.ratio, handles: next.handles } })
}
const plates = computed({ get: () => pin.value?.plates ?? 1, set: (n) => setPin({ plates: n }) })
const lastSetup = ref<{ id: string; ratio: 1 | 2; handles: 1 | 2 } | null>(null)
function byPlate(on: boolean) {
  const c = cur.value
  if (!c || !ex.value || !spec.value || on === !!pin.value) return
  const kept = lastSetup.value?.id === ex.value.id ? lastSetup.value : null
  const setup = { ratio: kept?.ratio ?? 2, handles: kept?.handles ?? (ex.value.equipment === 'smith' ? 2 : 1) } as const
  if (pin.value) lastSetup.value = { id: ex.value.id, ratio: pin.value.ratio, handles: pin.value.handles }
  // The way of entering applies to every set still to do, so the exercise doesn't end up mixed.
  const change = (e: SetEntry) => Object.assign(e, on ? toStack(e.weight, e.unit, setup, spec.value!) : toPlain(e, unit.value))
  for (const g of c.item.groups) for (const e of g.entries) if (e.doneAt === null || e === c.entry) if (on !== !!e.stack) change(e)
  void save('exercises', { ...ex.value, stack: on ? setup : null })
}
const rowNote = (e: SetEntry) =>
  [e.stack && `#${e.stack.plates}${e.stack.addon ? '+' : ''}`, e.rir !== null && `RIR ${e.rir}${e.rir === 4 ? '+' : ''}`].filter(Boolean).join(' ')

// Keep the set being logged in view above the dock.
const list = ref<HTMLElement>()
watch(() => cursor.value?.groupId, () => void nextTick(() => list.value?.querySelector('.now')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })), { flush: 'post' })
</script>
<template>
  <template v-if="w">
    <main class="page session">
      <header class="bar">
        <RouterLink class="iconbtn" to="/" aria-label="Minimize workout"><Icon name="down" /></RouterLink>
        <span class="bar-name">{{ w.name }}</span>
        <span class="num muted">{{ clock((now - w.startedAt) / 1000) }}</span>
        <button class="bar-end" @click="panel = 'finish'">Finish</button>
      </header>

      <template v-if="item">
        <h1 class="title">{{ exerciseName(item.exerciseId) }}</h1>
        <section class="head">
          <p class="muted">{{ item.target.sets }} × {{ repRange(item.target) }}<template v-if="item.target.weight"> at {{ load(item.target, unit, ex) }} {{ unit }}</template><template v-if="item.target.rir !== null">, {{ item.target.rir }} in reserve</template></p>
          <p v-if="last">Last, {{ ago(last.workout.startedAt) }}: <span class="num">{{ last.item.groups.filter((g) => g.kind !== 'warmup').map((g) => groupText(g, unit, ex)).join(', ') }}</span></p>
          <p v-else class="muted">First time. Set the weight once and it fills in next session.</p>
          <button v-if="ex?.note" class="note" @click="openNote"><Icon name="note" /><span>{{ ex.note }}</span></button>
          <p v-if="!gymHas(ex)" class="flag"><span>{{ gym?.name }} has no {{ ex?.equipment }}.</span><button @click="panel = 'swap'">Swap it</button></p>
          <p v-if="suggestion" class="flag tip"><span>{{ suggestion.text }}</span><button v-if="suggestion.kind !== 'repeat'" @click="applySuggestion(item, suggestion, loads, spec)">Use</button></p>
        </section>

        <ol ref="list" class="sets" aria-label="Sets">
          <li v-for="g in item.groups" :key="g.id" :class="{ now: cur?.group.id === g.id, done: isDone(g) }">
            <button
              class="badge"
              :class="g.kind"
              :aria-label="`Set ${badge(item, g)}: change type or remove`"
              @click="kindOf = g.id; panel = 'kind'"
            >
              {{ badge(item, g) }}
            </button>
            <button
              v-for="e in g.entries"
              :key="e.side"
              class="cell"
              :class="[e.side, { sel: cur?.entry === e, ok: e.doneAt !== null }]"
              :aria-pressed="cur?.entry === e"
              @click="select(item, g, e.side)"
            >
              <i v-if="e.side !== 'both'">{{ e.side === 'left' ? 'L' : 'R' }}</i>
              <span class="what"><span class="num">{{ load(e, unit, ex) }} × {{ e.reps }}</span><small v-if="rowNote(e)">{{ rowNote(e) }}</small></span>
              <Icon v-if="e.doneAt !== null" name="check" />
            </button>
          </li>
        </ol>
        <div class="extras">
          <button class="btn line" @click="extra('warmup')"><Icon name="plus" />Warm-up</button>
          <button class="btn line" @click="extra('work')"><Icon name="plus" />Set</button>
        </div>
      </template>
      <section v-else class="stack">
        <h1>Nothing here yet</h1>
        <p class="muted">Add an exercise to start logging.</p>
      </section>
    </main>

    <section ref="dock" class="dock" aria-label="Log a set">
      <RestBar v-if="state.rest" />
      <template v-if="cur">
        <PinControls
          v-if="canStack"
          :pin="pin"
          :spec="spec!"
          :smith="ex?.equipment === 'smith'"
          @mode="byPlate"
          @change="setPin"
        />
        <div class="pair">
          <Stepper
            v-if="pin"
            v-model="plates"
            :label="`= ${load(cur.entry, unit, ex)} ${unit}`"
            name="Plate number"
            whole
            :min="1"
            :max="spec!.plates"
          />
          <Stepper
            v-else
            ref="weightBox"
            v-model="weight"
            :label="unit"
            name="Weight"
            :loads="loads"
            :show="weight === 0 && ex?.equipment === 'bodyweight' ? 'BW' : undefined"
          />
          <Stepper
            v-model="cur.entry.reps"
            label="reps"
            name="Reps"
            whole
            :min="1"
            :max="200"
          />
        </div>
        <div
          v-if="state.settings.trackRir && (cur.group.kind === 'work' || cur.group.kind === 'drop')"
          class="rir"
          role="group"
          aria-label="Reps in reserve"
        >
          <span>RIR</span>
          <button
            v-for="n in [0, 1, 2, 3, 4]"
            :key="n"
            :aria-pressed="cur.entry.rir === n"
            @click="cur.entry.rir = cur.entry.rir === n ? null : n"
          >
            {{ n }}{{ n === 4 ? '+' : '' }}
          </button>
        </div>
        <div class="go">
          <template v-if="cur.entry.doneAt === null">
            <button v-if="cur.group.entries.length > 1 && !hasDone(cur.group)" class="btn alt" @click="log(true)">Both same</button>
            <button class="btn main" @click="log()">Log {{ cur.entry.side === 'both' ? setName : cur.entry.side }}</button>
          </template>
          <template v-else>
            <button class="btn alt" @click="unlog">Un-log</button>
            <button class="btn main" @click="resume()">Done editing</button>
          </template>
        </div>
      </template>
      <div v-else class="go">
        <button v-if="allDone" class="btn main" @click="panel = 'finish'">Finish workout</button>
        <button v-else-if="item" class="btn main" @click="resume()">Go to next set</button>
        <button v-else class="btn main" @click="panel = 'add'"><Icon name="plus" />Add exercise</button>
      </div>
      <nav class="acts" aria-label="Workout actions">
        <button :disabled="!item" @click="panel = 'swap'"><Icon name="swap" />Swap</button>
        <button :disabled="!item" :aria-pressed="uni" @click="toggleSides"><Icon name="sides" />L / R</button>
        <button @click="panel = 'list'"><Icon name="list" />{{ nDone }} of {{ w.items.length }}</button>
        <button @click="panel = 'more'"><Icon name="more" />More</button>
      </nav>
    </section>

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

    <Sheet v-if="panel === 'list'" title="Exercises" @close="panel = null">
      <div class="rows">
        <button
          v-for="i in w.items"
          :key="i.id"
          :aria-current="i === item || undefined"
          @click="jump(i)"
        >
          <span class="grow"><span :class="{ here: i === item }">{{ exerciseName(i.exerciseId) }}</span><span class="muted small">{{ i.groups.filter((g) => isWork(g) && isDone(g)).length }} of {{ plural(i.groups.filter(isWork).length, 'set') }}<template v-if="i.swappedFrom">, instead of {{ exerciseName(i.swappedFrom) }}</template></span></span>
          <Icon v-if="itemDone(i)" name="check" class="tick" />
        </button>
      </div>
      <button class="btn line" @click="panel = 'add'"><Icon name="plus" />Add exercise</button>
    </Sheet>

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
        <button v-if="item" @click="openNote"><Icon name="note" /><span class="grow">{{ ex?.note ? 'Edit' : 'Add' }} exercise note</span></button>
        <button v-if="state.routines.length" @click="panel = 'routine'"><Icon name="swap" /><span class="grow">Switch to another routine</span></button>
        <button @click="setUnit(unit === 'lb' ? 'kg' : 'lb'); panel = null"><Icon name="barbell" /><span class="grow">Show weights in {{ unit === 'lb' ? 'kg' : 'lb' }}</span></button>
        <button v-if="item" @click="removeItem"><Icon name="trash" /><span class="grow">Remove {{ exerciseName(item.exerciseId) }}</span></button>
        <button @click="panel = 'finish'"><Icon name="check" /><span class="grow">Finish workout</span></button>
      </div>
    </Sheet>

    <Sheet v-if="panel === 'routine'" title="Switch to another routine" @close="panel = null">
      <p class="muted">Sets you have logged stay in this workout.</p>
      <div class="rows">
        <button v-for="r in state.routines.filter((x) => x.id !== w!.routineId && x.items.length)" :key="r.id" @click="changeRoutine(r.id)">
          <span class="grow"><span>{{ r.name }}</span><span class="muted small">{{ plural(r.items.length, 'exercise') }}</span></span>
        </button>
      </div>
    </Sheet>

    <Sheet v-if="panel === 'kind' && kindGroup && item" :title="`Set ${badge(item, kindGroup)}`" @close="panel = null">
      <div class="rows">
        <button
          v-for="k in KINDS"
          :key="k.kind"
          :aria-pressed="kindGroup.kind === k.kind"
          @click="setKind(k.kind)"
        >
          <span class="grow"><span>{{ k.label }}</span><span class="muted small">{{ k.hint }}</span></span><Icon v-if="kindGroup.kind === k.kind" name="check" />
        </button>
      </div>
      <button class="btn line danger" @click="dropSet"><Icon name="trash" />Remove set</button>
    </Sheet>

    <Sheet v-if="panel === 'note'" title="Exercise note" @close="saveNote">
      <label class="field">Shown every time you do {{ exerciseName(item!.exerciseId) }}<textarea
        v-model="note"
        rows="4"
        maxlength="500"
        placeholder="Seat height, grip, cues"
      /></label>
      <button class="btn main" @click="saveNote">Save note</button>
    </Sheet>

    <Sheet v-if="panel === 'finish'" :title="totals.sets ? 'Finish workout?' : 'Nothing logged yet'" @close="panel = null">
      <template v-if="totals.sets">
        <p>{{ plural(totals.sets, 'set') }}, {{ fmt(totals.volume, 0) }} {{ unit }} lifted in total.<template v-if="!allDone"> Sets you didn’t log are left out.</template></p>
        <label class="field">Workout note<textarea
          v-model="w.note"
          rows="2"
          maxlength="1000"
          placeholder="How it went"
        /></label>
        <p v-if="saveFailed" class="error" role="alert">Not saved. Your sets are still here. Free up some space on your phone, then try again.</p>
        <button class="btn main" :disabled="saving" @click="finish">Save workout</button>
      </template>
      <p v-else>Log at least one working set to save this workout.</p>
      <button class="btn line danger" @click="panel = 'discard'">Discard workout</button>
    </Sheet>
    <Sheet v-if="panel === 'discard'" title="Discard this workout?" @close="panel = null">
      <p>{{ totals.sets ? `${plural(totals.sets, 'logged set')} will be lost. This can’t be undone.` : 'Nothing has been logged.' }}</p>
      <button class="btn danger" @click="discard">Discard workout</button>
      <button class="btn line" @click="panel = null">Keep going</button>
    </Sheet>
  </template>
</template>
<style scoped>
.session { padding-top: calc(env(safe-area-inset-top, 0px) + 4px); gap: 10px; }
.bar { display: flex; align-items: center; gap: 8px; margin: 0 -12px; }
.bar-name { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar-end { min-height: 48px; padding: 0 14px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.session { padding-bottom: 84px; }
.now { scroll-margin: 60px 0 84px; }
.head { display: grid; gap: 4px; }
.title { font-size: 34px; position: sticky; top: calc(-4px - env(safe-area-inset-top, 0px)); padding-top: calc(4px + env(safe-area-inset-top, 0px)); background: var(--bg); z-index: 1; }
.note { display: flex; gap: 8px; text-align: left; min-height: 44px; align-items: center; color: var(--muted); }
.note .icon { width: 20px; height: 20px; }
.flag { display: flex; align-items: center; gap: 8px; background: var(--surface); border-radius: var(--r); padding-left: 14px; min-height: 48px; font-weight: 500; }
.flag span { flex: 1; padding: 6px 0; }
.flag button { min-height: 48px; padding: 0 16px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
.flag.tip { box-shadow: inset 4px 0 0 var(--act); }
.sets { display: grid; gap: 6px; grid-template-columns: minmax(0, 1fr); }
.sets li { display: flex; gap: 6px; }
.badge { width: 46px; flex: none; border-radius: 10px; font: 700 22px/1 var(--cond); background: var(--sunk); color: var(--muted); }
.now .badge { background: var(--ink); color: var(--bg); }
.cell { flex: 1; min-width: 0; min-height: 50px; border-radius: 10px; background: var(--surface); display: flex; align-items: center; gap: 6px; padding: 0 10px; font: 600 22px/1 var(--cond); box-shadow: inset 0 0 0 2px transparent; }
.what { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; white-space: nowrap; }
.left .what, .right .what { flex-direction: column; align-items: flex-start; gap: 3px; }
.left, .right { padding: 0 7px; }
.cell small { font: 500 13px/1 Barlow, sans-serif; color: var(--muted); }
.cell i { font-style: normal; border-radius: 6px; padding: 4px 6px; color: #fff; font-size: 16px; }
.left i { background: var(--left); } .right i { background: #b9440f; }
.cell:not(.ok) { color: var(--muted); }
.cell.sel { box-shadow: inset 0 0 0 3px var(--act); color: var(--ink); }
.cell .icon { color: var(--done); width: 20px; height: 20px; }
.extras { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.extras .btn { min-height: 48px; }
.dock {
  --surface: #ffffff1f; --sunk: var(--dock-2); --ink: var(--dock-ink); --muted: var(--dock-muted); --line: #ffffff38; --on-ink: var(--dock);
  flex: none; background: var(--dock); color: var(--dock-ink); padding: 10px 12px var(--safe-b); display: grid; gap: 8px; border-radius: 18px 18px 0 0;
}
.rir { display: grid; grid-template-columns: auto repeat(5, 1fr); gap: 6px; align-items: center; }
.rir span { font-weight: 600; font-size: 14px; color: var(--dock-muted); padding: 0 4px; }
.rir button { min-height: 44px; border-radius: 10px; background: var(--dock-2); font-weight: 600; }
.rir button[aria-pressed='true'] { background: var(--dock-ink); color: var(--dock); }
.go { display: flex; gap: 8px; }
.go .main { min-height: 64px; font-size: 28px; }
.alt { min-height: 64px; background: var(--dock-2); }
.acts { display: grid; grid-template-columns: repeat(4, 1fr); }
.acts button { min-height: 54px; display: grid; justify-items: center; align-content: center; gap: 1px; font-size: 13px; font-weight: 500; color: var(--dock-muted); }
.acts button[aria-pressed='true'] { color: var(--act); }
.here { font-weight: 600; }
.tick { color: var(--done); }
@media (max-width: 350px) { .cell.left, .cell.right { font-size: 19px; gap: 4px; padding: 0 5px; } .cell i { padding: 4px; } }
@media (max-height: 640px) {
  .title { font-size: 26px; }
  .dock { gap: 6px; padding-top: 8px; }
  .dock :deep(.stepper-btns button) { min-height: 46px; }
  .dock :deep(.stepper input) { font-size: 32px; }
  .go .main, .alt { min-height: 56px; }
}
</style>
