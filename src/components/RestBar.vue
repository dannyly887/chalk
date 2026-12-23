<script setup lang="ts">
import { computed } from 'vue'
import { adjustRest, restDone, restLeft, stopRest } from '../rest'
import { state } from '../store'
import { clock } from '../lib/format'

defineProps<{ compact?: boolean }>()
const part = computed(() => (state.rest && restLeft.value !== null ? Math.max(0, Math.min(1, restLeft.value / state.rest.total)) : 0))
const text = computed(() => (restDone.value ? `+${clock(-restLeft.value!)}` : clock(Math.ceil(restLeft.value ?? 0))))
</script>
<template>
  <span v-if="compact" class="rest-mini" :class="{ over: restDone }">{{ restDone ? 'Rest over' : 'Rest' }} {{ text }}</span>
  <div
    v-else
    class="rest"
    :class="{ over: restDone }"
    role="timer"
    :aria-label="restDone ? 'Rest is over' : 'Rest time left'"
  >
    <div class="rest-fill" :style="{ transform: `scaleX(${part})` }" />
    <span class="rest-text"><b>{{ text }}</b> {{ restDone ? 'Rest over' : 'Rest' }}</span>
    <template v-if="!restDone">
      <button aria-label="15 seconds less rest" @click="adjustRest(-15)">−15</button>
      <button aria-label="15 seconds more rest" @click="adjustRest(15)">+15</button>
    </template>
    <button @click="stopRest()">{{ restDone ? 'Clear' : 'Skip' }}</button>
  </div>
</template>
