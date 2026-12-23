<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { unit } from '../../store'
import { load, setNote } from '../../lib/format'
import { isDone, setBadge } from '../../lib/session'
import type { Exercise, SetEntry, SetGroup, WorkoutItem } from '../../types'
import Icon from '../Icon.vue'

const props = defineProps<{ item: WorkoutItem; exercise?: Exercise; current: SetEntry | null }>()
const emit = defineEmits<{ select: [SetGroup, SetEntry]; change: [SetGroup] }>()

const holds = (g: SetGroup) => !!props.current && g.entries.includes(props.current)
// Keep the set being logged in view above the dock.
const list = ref<HTMLElement>()
watch(() => props.item.groups.find(holds)?.id, async () => {
  await nextTick()
  list.value?.querySelector('.now')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
})
</script>
<template>
  <ol ref="list" class="sets" aria-label="Sets">
    <li v-for="g in item.groups" :key="g.id" :class="{ now: holds(g), done: isDone(g) }">
      <button class="badge" :aria-label="`Set ${setBadge(item, g)}: change type or remove`" @click="emit('change', g)">
        {{ setBadge(item, g) }}
      </button>
      <button
        v-for="e in g.entries"
        :key="e.side"
        class="cell"
        :class="[e.side, { sel: current === e, ok: e.doneAt !== null }]"
        :aria-pressed="current === e"
        @click="emit('select', g, e)"
      >
        <i v-if="e.side !== 'both'">{{ e.side === 'left' ? 'L' : 'R' }}</i>
        <span class="what">
          <span class="num">{{ load(e, unit, exercise) }} × {{ e.reps }}</span>
          <small v-if="setNote(e)">{{ setNote(e) }}</small>
        </span>
        <Icon v-if="e.doneAt !== null" name="check" />
      </button>
    </li>
  </ol>
</template>
<style scoped>
.sets { display: grid; gap: 6px; grid-template-columns: minmax(0, 1fr); }
.sets li { display: flex; gap: 6px; }
.now { scroll-margin: 60px 0 84px; }
.badge { width: 46px; flex: none; border-radius: 10px; font: 700 22px/1 var(--cond); background: var(--sunk); color: var(--muted); }
.now .badge { background: var(--ink); color: var(--bg); }
.cell {
  flex: 1; min-width: 0; min-height: 50px; border-radius: 10px; background: var(--surface); display: flex; align-items: center; gap: 6px;
  padding: 0 10px; font: 600 22px/1 var(--cond); box-shadow: inset 0 0 0 2px transparent;
}
.what { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; white-space: nowrap; }
.left .what, .right .what { flex-direction: column; align-items: flex-start; gap: 3px; }
.left, .right { padding: 0 7px; }
.cell small { font: 500 13px/1 Barlow, sans-serif; color: var(--muted); }
.cell i { font-style: normal; border-radius: 6px; padding: 4px 6px; color: #fff; font-size: 16px; }
.left i { background: var(--left); }
.right i { background: #b9440f; }
.cell:not(.ok) { color: var(--muted); }
.cell.sel { box-shadow: inset 0 0 0 3px var(--act); color: var(--ink); }
.cell .icon { color: var(--done); width: 20px; height: 20px; }
@media (max-width: 350px) { .cell.left, .cell.right { font-size: 19px; gap: 4px; padding: 0 5px; } .cell i { padding: 4px; } }
</style>
