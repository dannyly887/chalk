<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { state, unit } from '../../store'
import { ago, load, setNote } from '../../lib/format'
import { isDone, lastSession, previous, setBadge } from '../../lib/session'
import type { Exercise, SetEntry, SetGroup, WorkoutItem } from '../../types'
import Icon from '../Icon.vue'

const props = defineProps<{ item: WorkoutItem; exercise?: Exercise; current: SetEntry | null; marks: Map<SetEntry, string> }>()
const emit = defineEmits<{ select: [SetGroup, SetEntry]; change: [SetGroup] }>()

const last = computed(() => lastSession(props.item.exerciseId, state.workouts))
function before(g: SetGroup, e: SetEntry) {
  const was = previous(props.item, g, e.side, last.value?.item ?? null)
  return was ? `${load(was, unit.value, props.exercise)} × ${was.reps}` : '–'
}

const holds = (g: SetGroup) => !!props.current && g.entries.includes(props.current)
// Keep the set being logged in view above the dock.
const list = ref<HTMLElement>()
watch(() => props.current, async () => {
  await nextTick()
  list.value?.querySelector('.sel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
})
</script>
<template>
  <div ref="list" class="sets">
    <p class="heads" aria-hidden="true">
      <span>Set</span><span>{{ last ? ago(last.workout.startedAt) : 'Last time' }}</span><span>Today</span>
    </p>
    <ol aria-label="Sets">
      <li v-for="g in item.groups" :key="g.id" :class="{ now: holds(g), done: isDone(g) }">
        <button class="badge" :aria-label="`Set ${setBadge(item, g)}: change type or remove`" @click="emit('change', g)">
          {{ setBadge(item, g) }}
        </button>
        <div class="entries">
          <button
            v-for="e in g.entries"
            :key="e.side"
            class="entry num"
            :class="{ sel: current === e, ok: e.doneAt !== null }"
            :aria-pressed="current === e"
            @click="emit('select', g, e)"
          >
            <span class="was"><span class="sr">Last time </span>{{ before(g, e) }}</span>
            <i v-if="e.side !== 'both'" :class="e.side">{{ e.side === 'left' ? 'L' : 'R' }}</i>
            <span class="is"><span class="sr">Today </span>{{ load(e, unit, exercise) }} × {{ e.reps }}</span>
            <small v-if="setNote(e)">{{ setNote(e) }}</small>
            <span v-if="marks.has(e)" class="pr">PR<span class="sr">, {{ marks.get(e) }}</span></span>
            <Icon v-else-if="e.doneAt !== null" name="check" />
          </button>
        </div>
      </li>
    </ol>
  </div>
</template>
<style scoped>
.sets { margin: 0 calc(-1 * var(--s4)); }
.heads { display: flex; font-size: var(--t2); color: var(--muted); padding-bottom: var(--s1); }
.heads span:nth-child(1) { width: 56px; text-align: center; }
.heads span:nth-child(2) { width: 98px; }
li { display: flex; border-top: 1px solid var(--line); }
li:last-child { border-bottom: 1px solid var(--line); }
.badge { width: 56px; flex: none; font: 700 var(--t4)/1 var(--cond); color: var(--muted); }
.now .badge { color: var(--ink); }
.entries { flex: 1; min-width: 0; }
.entry {
  width: 100%; min-height: var(--tap); display: flex; align-items: center; gap: var(--s2); padding-right: var(--s4); text-align: left;
  font: 600 var(--t4)/1 var(--cond); color: var(--muted); white-space: nowrap;
}
.entry + .entry { border-top: 1px solid var(--line); }
.was { width: 90px; flex: none; color: var(--muted); }
.is { flex: 1; }
.entry small { font: 500 var(--t2)/1 var(--text); color: var(--muted); }
.entry i { font-style: normal; width: 1em; }
.left { color: var(--left); }
.right { color: var(--right); }
.ok { color: var(--ink); }
.ok .icon { color: var(--done); }
/* The set you are on is the loudest thing in the list. */
.sel {
  background: var(--raised); color: var(--ink); box-shadow: inset 4px 0 0 var(--act); padding-left: var(--s2);
  margin-left: calc(-1 * var(--s2)); width: calc(100% + var(--s2));
}
.sel .is { font-size: 28px; font-weight: 700; }
.badge:focus-visible, .entry:focus-visible { outline-offset: -3px; }
@media (max-width: 350px) { .badge, .heads span:nth-child(1) { width: 44px; } .was, .heads span:nth-child(2) { width: 80px; } }
</style>
