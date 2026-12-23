<script setup lang="ts">
import { ref } from 'vue'
import { exerciseName } from '../../store'
import { plural } from '../../lib/format'
import { isDone, isWork, itemDone } from '../../lib/session'
import type { WorkoutItem } from '../../types'
import Icon from '../Icon.vue'
import Sheet from '../Sheet.vue'

defineProps<{ items: WorkoutItem[]; current: WorkoutItem | null }>()
const emit = defineEmits<{ close: []; jump: [WorkoutItem]; move: [from: number, to: number]; add: [] }>()
const ordering = ref(false)

const progress = (i: WorkoutItem) =>
  `${i.groups.filter((g) => isWork(g) && isDone(g)).length} of ${plural(i.groups.filter(isWork).length, 'set')}`
</script>
<template>
  <Sheet title="Exercises" @close="emit('close')">
    <ol v-if="ordering" class="rows">
      <li v-for="(i, n) in items" :key="i.id">
        <span class="grow">{{ exerciseName(i.exerciseId) }}</span>
        <button
          class="iconbtn"
          :disabled="n === 0"
          :aria-label="`Move ${exerciseName(i.exerciseId)} up`"
          @click="emit('move', n, n - 1)"
        >
          <Icon name="up" />
        </button>
        <button
          class="iconbtn"
          :disabled="n === items.length - 1"
          :aria-label="`Move ${exerciseName(i.exerciseId)} down`"
          @click="emit('move', n, n + 1)"
        >
          <Icon name="dn" />
        </button>
      </li>
    </ol>
    <div v-else class="rows">
      <button
        v-for="i in items"
        :key="i.id"
        :aria-current="i === current || undefined"
        @click="emit('jump', i)"
      >
        <span class="grow">
          <span :class="{ here: i === current }">{{ exerciseName(i.exerciseId) }}</span>
          <span class="muted small">
            {{ progress(i) }}<template v-if="i.swappedFrom">, instead of {{ exerciseName(i.swappedFrom) }}</template>
          </span>
        </span>
        <Icon v-if="itemDone(i)" name="check" class="tick" />
      </button>
    </div>
    <button v-if="ordering" class="btn main" @click="ordering = false">Done</button>
    <div v-else class="pair">
      <button class="btn line" :disabled="items.length < 2" @click="ordering = true"><Icon name="swap" class="turned" />Reorder</button>
      <button class="btn line" @click="emit('add')"><Icon name="plus" />Add</button>
    </div>
  </Sheet>
</template>
<style scoped>
.here { font-weight: 600; }
.turned { transform: rotate(90deg); }
.tick { color: var(--done); }
</style>
