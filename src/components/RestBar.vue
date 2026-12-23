<script setup lang="ts">
import { computed } from 'vue'
import { adjustRest, restDone, restLeft, stopRest } from '../rest'
import { state } from '../store'
import { clock } from '../lib/format'

defineProps<{ compact?: boolean }>()
const part = computed(() => (state.rest && restLeft.value !== null ? Math.max(0, Math.min(1, restLeft.value / state.rest.total)) : 0))
const text = computed(() => {
  const left = restLeft.value ?? 0
  return restDone.value ? `+${clock(-left)}` : clock(Math.ceil(left))
})
</script>
<template>
  <span v-if="compact" class="rest-mini">{{ restDone ? 'Rest over' : 'Rest' }} {{ text }}</span>
  <div
    v-else
    class="rest"
    :class="{ over: restDone }"
    role="timer"
    :aria-label="restDone ? 'Rest is over' : 'Rest time left'"
  >
    <div class="rest-fill" :style="{ transform: `scaleX(${part})` }" />
    <span class="rest-text"><b>{{ text }}</b> <span class="word">{{ restDone ? 'Rest over' : 'Rest' }}</span></span>
    <slot />
    <template v-if="!restDone">
      <button aria-label="15 seconds less rest" @click="adjustRest(-15)">−15</button>
      <button aria-label="15 seconds more rest" @click="adjustRest(15)">+15</button>
    </template>
    <button :aria-label="restDone ? 'Clear the timer' : 'Skip the rest'" @click="stopRest()">{{ restDone ? 'Clear' : 'Skip' }}</button>
  </div>
</template>
<style scoped>
.rest {
  position: relative; display: flex; align-items: center; min-height: var(--tap); overflow: hidden; isolation: isolate;
  border-radius: var(--r);
}
.rest-fill {
  position: absolute; inset: 0; background: var(--press); transform-origin: left; z-index: -1;
  transition: transform .25s linear;
}
.rest-text { flex: 1; padding-left: var(--s3); font-weight: 500; white-space: nowrap; }
.rest-text b { font: 600 var(--t5)/1.2 var(--text); font-variant-numeric: tabular-nums; margin-right: var(--s1); }
.rest :deep(button) { min-height: var(--tap); min-width: 52px; font-weight: 600; font-variant-numeric: tabular-nums; }
.rest :deep(button:focus-visible) { outline-offset: -3px; }
.rest.over { background: var(--alert); color: var(--alert-ink); }
@media (max-width: 350px) { .rest:not(.over) .word { display: none; } }
.rest-mini { font-variant-numeric: tabular-nums; }
</style>
