<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { exerciseName } from '../../store'
import { setsDone } from '../../lib/session'
import type { WorkoutItem } from '../../types'
import Icon from '../Icon.vue'

/** Every exercise as one numbered button, for jumping around without opening the list. */
const props = defineProps<{ items: WorkoutItem[]; current: WorkoutItem | null }>()
const emit = defineEmits<{ jump: [WorkoutItem] }>()

const label = (i: WorkoutItem, n: number) => {
  const { done, all } = setsDone(i)
  return `${n + 1}. ${exerciseName(i.exerciseId)}, ${done} of ${all} sets`
}
const strip = ref<HTMLElement>()
watch(() => props.current?.id, async () => {
  await nextTick()
  strip.value?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
})
</script>
<template>
  <nav ref="strip" class="strip" aria-label="Exercises">
    <button
      v-for="(i, n) in items"
      :key="i.id"
      class="num"
      :aria-current="i === current || undefined"
      :aria-label="label(i, n)"
      @click="emit('jump', i)"
    >
      <span>
        <Icon v-if="setsDone(i).done === setsDone(i).all" name="check" />
        <template v-else>{{ n + 1 }}</template>
        <i :style="{ transform: `scaleX(${setsDone(i).done / (setsDone(i).all || 1)})` }" />
      </span>
    </button>
  </nav>
</template>
<style scoped>
.strip { display: flex; margin: 0 -2px; overflow-x: auto; scrollbar-width: none; }
.strip::-webkit-scrollbar { display: none; }
button { flex: 1 0 44px; min-height: var(--tap); padding: 6px 2px; }
span {
  position: relative; height: 100%; min-height: 36px; display: grid; place-items: center; overflow: hidden;
  background: var(--panel); color: var(--muted); border-radius: var(--r); font-weight: 600; font-size: var(--t2);
}
[aria-current] span { background: var(--act); color: var(--act-ink); }
.icon { width: 18px; height: 18px; color: var(--done); }
[aria-current] .icon { color: inherit; }
i { position: absolute; inset: auto 0 0; height: 3px; background: var(--done); transform-origin: left; }
button:focus-visible { outline-offset: -3px; }
</style>
