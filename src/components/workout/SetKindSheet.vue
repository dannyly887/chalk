<script setup lang="ts">
import type { SetKind } from '../../types'
import Icon from '../Icon.vue'
import Sheet from '../Sheet.vue'

defineProps<{ title: string; kind: SetKind }>()
const emit = defineEmits<{ close: []; pick: [SetKind]; remove: [] }>()

const KINDS: { kind: SetKind; label: string; hint: string }[] = [
  { kind: 'work', label: 'Working set', hint: 'Counts toward records, volume and weekly sets' },
  { kind: 'warmup', label: 'Warm-up', hint: 'Kept out of records and totals' },
  { kind: 'drop', label: 'Drop set', hint: 'No rest before it. Counts toward volume only' },
  { kind: 'failure', label: 'To failure', hint: 'A working set taken until you can’t do another rep' },
]
</script>
<template>
  <Sheet :title="title" @close="emit('close')">
    <div class="rows">
      <button
        v-for="k in KINDS"
        :key="k.kind"
        :aria-pressed="kind === k.kind"
        @click="emit('pick', k.kind)"
      >
        <span class="grow"><span>{{ k.label }}</span><span class="muted small">{{ k.hint }}</span></span>
        <Icon v-if="kind === k.kind" name="check" />
      </button>
    </div>
    <button class="btn line danger" @click="emit('remove')"><Icon name="trash" />Remove set</button>
  </Sheet>
</template>
