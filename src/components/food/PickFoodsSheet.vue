<script setup lang="ts">
import { computed, ref } from 'vue'
import { amountText, eaten, total } from '../../lib/food'
import { fmt } from '../../lib/units'
import type { FoodEntry } from '../../types'
import Icon from '../Icon.vue'
import Sheet from '../Sheet.vue'

/** Pick some of a day's foods: to copy them, or to save them as one. */
const props = defineProps<{ title: string; entries: FoodEntry[]; action: string; all?: boolean; least?: number; empty?: string }>()
const emit = defineEmits<{ close: []; pick: [FoodEntry[]] }>()
const chosen = ref(new Set(props.all ? props.entries.map((e) => e.id) : []))
const picked = computed(() => props.entries.filter((e) => chosen.value.has(e.id)))
const sum = computed(() => total(picked.value))
function tap(id: string) {
  if (!chosen.value.delete(id)) chosen.value.add(id)
}
</script>
<template>
  <Sheet :title="title" @close="emit('close')">
    <slot />
    <div v-if="entries.length" class="rows">
      <button
        v-for="e in entries"
        :key="e.id"
        :aria-pressed="chosen.has(e.id)"
        @click="tap(e.id)"
      >
        <span class="grow">
          <span>{{ e.name }}</span>
          <span class="muted small num">
            {{ [amountText(e), `${fmt(eaten(e).kcal, 0)} cal`, `${fmt(eaten(e).protein, 0)} g protein`].filter(Boolean).join(', ') }}
          </span>
        </span>
        <Icon :name="chosen.has(e.id) ? 'check' : 'plus'" :class="{ muted: !chosen.has(e.id) }" />
      </button>
    </div>
    <p v-else class="muted">{{ empty }}</p>
    <p v-if="picked.length" class="num">{{ fmt(sum.kcal, 0) }} calories, {{ fmt(sum.protein, 0) }} g protein</p>
    <template v-if="entries.length" #foot>
      <button class="btn main" :disabled="picked.length < (least ?? 1)" @click="emit('pick', picked)">{{ action }}</button>
    </template>
  </Sheet>
</template>
