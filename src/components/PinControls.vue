<script setup lang="ts">
import type { StackSpec, StackUse } from '../types'
import { unit } from '../store'

defineProps<{ pin: StackUse | null; spec: StackSpec; smith: boolean }>()
const emit = defineEmits<{ mode: [byPlate: boolean]; change: [Partial<StackUse>] }>()
</script>
<template>
  <div class="rig" role="group" aria-label="How the weight is set">
    <span class="segments">
      <button :aria-pressed="!pin" @click="emit('mode', false)">{{ unit }}</button>
      <button :aria-pressed="!!pin" @click="emit('mode', true)">Plate #</button>
    </span>
    <template v-if="pin">
      <span class="segments">
        <button
          v-for="r in ([2, 1] as const)"
          :key="r"
          :aria-pressed="pin.ratio === r"
          @click="emit('change', { ratio: r })"
        >
          {{ r }}:1
        </button>
      </span>
      <button
        v-if="!smith"
        class="flip"
        :aria-label="`Using ${pin.handles === 1 ? 'one handle' : 'both handles'}. Tap to change`"
        @click="emit('change', { handles: pin.handles === 1 ? 2 : 1 })"
      >
        {{ pin.handles === 1 ? '1 handle' : 'Both' }}
      </button>
      <button
        v-if="spec.addon"
        class="flip"
        role="checkbox"
        :aria-checked="pin.addon"
        aria-label="Add-on weight"
        @click="emit('change', { addon: !pin.addon })"
      >
        Add-on
      </button>
    </template>
  </div>
</template>
<style scoped>
.rig { display: flex; gap: var(--s2); }
.rig .segments button { flex: auto; }
.rig button { font-size: var(--t2); min-width: 44px; padding: 0 6px; white-space: nowrap; }
.flip { flex: 1; min-height: var(--tap); border-radius: var(--r); background: var(--raised); color: var(--muted); font-weight: 600; }
.flip[aria-checked='true'] { background: var(--ink); color: var(--bg); }
@media (max-width: 350px) { .rig { gap: var(--s1); } .rig button { padding: 0 3px; font-size: var(--t1); } }
</style>
