<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { state, unit } from '../../store'
import { ago, load } from '../../lib/format'
import { isDone, lastSession, previous, setBadge } from '../../lib/session'
import { dumbbells } from '../../lib/stats'
import type { Exercise, SetEntry, SetGroup, WorkoutItem } from '../../types'
import Icon from '../Icon.vue'
import SetFields, { type Field } from '../SetFields.vue'

const props = defineProps<{
  item: WorkoutItem
  exercise?: Exercise
  current: SetEntry | null
  field: Field
  draft: string | null
  marks: Map<SetEntry, string>
}>()
const emit = defineEmits<{ select: [SetGroup, SetEntry, Field]; tick: [SetGroup, SetEntry]; change: [SetGroup] }>()

const last = computed(() => lastSession(props.item.exerciseId, state.workouts))
function before(g: SetGroup, e: SetEntry) {
  const was = previous(props.item, g, e.side, last.value?.item ?? null)
  return was ? `${load(was, unit.value, props.exercise)} × ${was.reps}` : '–'
}
const nameOf = (g: SetGroup, e: SetEntry) => `Set ${setBadge(props.item, g)}${e.side === 'both' ? '' : ` ${e.side}`}`
const each = computed(() => dumbbells(props.exercise, props.item.groups[0]?.entries[0]?.side ?? 'both') === 2)

// Keep the set being logged in view above the dock.
const list = ref<HTMLElement>()
watch(() => props.current, async () => {
  await nextTick()
  list.value?.querySelector('.sel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}, { immediate: true })
</script>
<template>
  <div ref="list" class="sets">
    <p class="heads">
      <span class="badge">Set</span>
      <span class="was">{{ last ? ago(last.workout.startedAt) : 'Last time' }}</span>
      <span class="grow">{{ unit }}{{ each ? ' each' : '' }}</span>
      <span class="grow">Reps</span>
      <span class="end" />
    </p>
    <ol aria-label="Sets">
      <li v-for="g in item.groups" :key="g.id" :class="{ done: isDone(g), now: !!current && g.entries.includes(current) }">
        <button class="badge" :aria-label="`Set ${setBadge(item, g)}: change type or remove`" @click="emit('change', g)">
          {{ setBadge(item, g) }}
        </button>
        <div class="entries">
          <div
            v-for="e in g.entries"
            :key="e.side"
            class="entry num"
            :class="{ sel: current === e, ok: e.doneAt !== null }"
          >
            <span class="was"><span class="sr">Last time </span>{{ before(g, e) }}</span>
            <i v-if="e.side !== 'both'" :class="e.side" aria-hidden="true">{{ e.side === 'left' ? 'L' : 'R' }}</i>
            <SetFields
              :entry="e"
              :exercise="exercise"
              :name="nameOf(g, e)"
              :field="current === e ? field : null"
              :draft="draft"
              @pick="emit('select', g, e, $event)"
            />
            <span v-if="marks.has(e)" class="pr">PR<span class="sr">, {{ marks.get(e) }}</span></span>
            <button
              class="end tick"
              :aria-pressed="e.doneAt !== null"
              :aria-label="`${nameOf(g, e)} done`"
              @click="emit('tick', g, e)"
            >
              <Icon name="check" />
            </button>
          </div>
        </div>
      </li>
    </ol>
  </div>
</template>
<style scoped>
.sets { margin: 0 calc(-1 * var(--s4)); }
.heads { display: flex; font-size: var(--t2); color: var(--muted); text-align: center; }
li { display: flex; border-top: 1px solid var(--line); }
li:last-child { border-bottom: 1px solid var(--line); }
.badge { width: 44px; flex: none; }
li .badge { font-weight: 600; color: var(--muted); }
.entries { flex: 1; min-width: 0; }
.entry { display: flex; align-items: center; min-height: 52px; }
.entry + .entry { border-top: 1px solid var(--line); }
.was { width: 84px; flex: none; color: var(--muted); text-align: left; white-space: nowrap; }
.entry i { font-style: normal; font-weight: 600; width: 16px; flex: none; }
.left { color: var(--left); }
.right { color: var(--right); }
.end { width: 56px; flex: none; }
.tick { min-height: 52px; display: grid; place-items: center; }
.tick .icon {
  width: 32px; height: 32px; padding: 6px; border-radius: var(--r);
  box-shadow: inset 0 0 0 1px var(--press); color: var(--muted);
}
.ok, .done .badge { background: var(--done-bg); }
.ok .tick .icon { background: var(--done); box-shadow: none; color: var(--bg); }
/* The set you are on. */
.sel:not(.ok), .now:not(.done) .badge { background: var(--panel); }
.badge:focus-visible, .tick:focus-visible { outline-offset: -3px; }
@media (max-width: 350px) { .was { width: 60px; font-size: var(--t2); } .end { width: 48px; } }
</style>
