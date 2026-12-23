<script setup lang="ts">
import { computed } from 'vue'
import { state } from '../../store'
import { plural } from '../../lib/format'
import Sheet from '../Sheet.vue'

const props = defineProps<{ current: string | null }>()
const emit = defineEmits<{ close: []; pick: [string] }>()
const others = computed(() => state.routines.filter((r) => r.id !== props.current && r.items.length))
</script>
<template>
  <Sheet title="Switch to another routine" @close="emit('close')">
    <p class="muted">Sets you have logged stay in this workout.</p>
    <div class="rows">
      <button v-for="r in others" :key="r.id" @click="emit('pick', r.id)">
        <span class="grow"><span>{{ r.name }}</span><span class="muted small">{{ plural(r.items.length, 'exercise') }}</span></span>
      </button>
    </div>
  </Sheet>
</template>
