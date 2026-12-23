<script setup lang="ts">
import { exerciseName } from '../../store'
import { plural } from '../../lib/format'
import { isDone, isWork, itemDone } from '../../lib/session'
import type { WorkoutItem } from '../../types'
import Icon from '../Icon.vue'
import Sheet from '../Sheet.vue'

defineProps<{ items: WorkoutItem[]; current: WorkoutItem | null }>()
const emit = defineEmits<{ close: []; jump: [WorkoutItem]; add: [] }>()

const progress = (i: WorkoutItem) =>
  `${i.groups.filter((g) => isWork(g) && isDone(g)).length} of ${plural(i.groups.filter(isWork).length, 'set')}`
</script>
<template>
  <Sheet title="Exercises" @close="emit('close')">
    <div class="rows">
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
    <button class="btn line" @click="emit('add')"><Icon name="plus" />Add exercise</button>
  </Sheet>
</template>
<style scoped>
.here { font-weight: 600; }
.tick { color: var(--done); }
</style>
