<script setup lang="ts">
import type { StackSpec, StackUse } from '../types'
import { unit } from '../store'
import Icon from './Icon.vue'

defineProps<{ pin: StackUse | null; spec: StackSpec; smith: boolean }>()
const emit = defineEmits<{ mode: [byPlate: boolean]; change: [Partial<StackUse>] }>()
</script>
<template>
  <div class="rig" role="group" aria-label="How the weight is set">
    <span class="how"><button :aria-pressed="!pin" @click="emit('mode', false)">{{ unit }}</button><button :aria-pressed="!!pin" @click="emit('mode', true)">Plate #</button></span>
    <template v-if="pin">
      <span class="how"><button
        v-for="r in ([2, 1] as const)"
        :key="r"
        :aria-pressed="pin.ratio === r"
        @click="emit('change', { ratio: r })"
      >{{ r }}:1</button></span>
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
        <Icon v-if="pin.addon" name="check" />Add-on
      </button>
    </template>
  </div>
</template>
<style scoped>
.rig { display: flex; gap: 6px; }
.rig button { min-height: 44px; padding: 0 9px; border-radius: 9px; font-weight: 600; font-size: 15px; white-space: nowrap; }
.how { display: flex; background: var(--sunk); border-radius: 10px; }
.how button { color: var(--muted); min-width: 44px; }
.flip { padding: 0 4px !important; min-width: 44px; }
.how button[aria-pressed='true'], .flip[aria-checked='true'] { background: var(--ink); color: var(--on-ink, var(--bg)); }
.flip { flex: 1; background: var(--sunk); display: flex; align-items: center; justify-content: center; gap: 2px; }
.flip .icon { width: 18px; height: 18px; }
@media (max-width: 350px) { .rig { gap: 4px; } .rig button { padding: 0 5px; font-size: 14px; } .flip .icon { display: none; } .how button { min-width: 40px; } }
</style>
