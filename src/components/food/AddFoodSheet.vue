<script setup lang="ts">
import { computed, ref } from 'vue'
import { state } from '../../store'
import { COMMON_FOODS } from '../../lib/commonFoods'
import { amountText, eaten, lastAmount, searchFoods, usualFoods, type Amount } from '../../lib/food'
import { cap } from '../../lib/format'
import { fmt } from '../../lib/units'
import type { Food } from '../../types'
import Icon from '../Icon.vue'
import Sheet from '../Sheet.vue'

defineProps<{ copyLabel: string }>()
const emit = defineEmits<{
  close: []
  quick: []
  copy: []
  /** A food that isn't listed yet, with what was searched for. */
  make: [string]
  open: [Food]
  log: [Food, Amount]
}>()

const q = ref('')
const mine = computed(() => usualFoods(state.foods, state.diary, Date.now()))
const others = computed(() => {
  const ids = new Set(state.foods.map((f) => f.id))
  return COMMON_FOODS.filter((f) => !ids.has(f.id))
})
const rows = computed(() => {
  const list = q.value.trim() ? [...searchFoods(mine.value, q.value), ...searchFoods(others.value, q.value)] : mine.value
  return list.slice(0, 60).map((food) => {
    const by = lastAmount(food, state.diary)
    const has = eaten({ ...food, ...by })
    return { food, by, text: `${amountText({ ...food, ...by })}, ${fmt(has.kcal, 0)} cal, ${fmt(has.protein, 0)} g protein` }
  })
})
</script>
<template>
  <Sheet title="Add food" tall @close="emit('close')">
    <div class="pair">
      <button class="btn" @click="emit('quick')">Quick add</button>
      <button class="btn" @click="emit('copy')">{{ copyLabel }}</button>
    </div>
    <input
      v-model="q"
      class="search"
      type="search"
      placeholder="Search foods"
      aria-label="Search foods"
      autocomplete="off"
    />
    <h3 v-if="!q.trim() && rows.length">Your foods</h3>
    <ul v-if="rows.length" class="rows" aria-label="Foods">
      <li v-for="r in rows" :key="r.food.id">
        <button class="grow name" @click="emit('open', r.food)">
          <span>{{ r.food.name }}</span><span class="muted small num">{{ r.text }}</span>
        </button>
        <button class="iconbtn add" :aria-label="`Log ${r.food.name}, ${r.text}`" @click="emit('log', r.food, r.by)">
          <Icon name="plus" />
        </button>
      </li>
    </ul>
    <p v-else class="muted">
      <template v-if="q.trim()">No food matches. Make it once and it will be here next time.</template>
      <template v-else>Search for a food to start. What you log shows up here, one tap away.</template>
    </p>
    <button class="btn line" @click="emit('make', cap(q.trim()))">
      <Icon name="plus" />New food{{ q.trim() ? `: ${cap(q.trim())}` : '' }}
    </button>
  </Sheet>
</template>
<style scoped>
.rows > li { padding-block: 0; }
.name { min-height: 56px; text-align: left; }
.name > span { display: block; }
.add { background: var(--raised); }
.btn { min-width: 0; overflow-wrap: anywhere; }
</style>
