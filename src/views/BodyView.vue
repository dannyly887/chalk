<script setup lang="ts">
import { computed, ref } from 'vue'
import { removeWithUndo, saveBodyWeight, state, toast, today, unit } from '../store'
import { dayTime, shortDate } from '../lib/format'
import { convert, convertLoad, showWeight } from '../lib/units'
import { vBottomBar } from '../bottomBar'
import type { BodyWeight } from '../types'
import Icon from '../components/Icon.vue'
import LineChart from '../components/LineChart.vue'
import Stepper from '../components/Stepper.vue'

const last = computed(() => state.bodyweights.at(-1))
const day = ref(today())
const usual = unit.value === 'lb' ? 160 : 75
const weight = ref(last.value ? convertLoad(last.value.weight, last.value.unit, unit.value) : usual)
const series = computed(() => [{
  key: 'body',
  name: 'Body weight',
  color: 'var(--both)',
  points: state.bodyweights.map((b) => ({ t: dayTime(b.day), v: convert(b.weight, b.unit, unit.value) })),
}])
const drop = (b: BodyWeight) => removeWithUndo('bodyweights', b, 'Entry deleted.')
async function log() {
  if (!day.value || weight.value <= 0) return
  await saveBodyWeight(day.value, weight.value)
  toast(`Saved ${weight.value} ${unit.value} for ${shortDate(dayTime(day.value))}.`)
}
</script>
<template>
  <main class="page">
    <header class="top">
      <RouterLink class="iconbtn" to="/progress" aria-label="Back to progress"><Icon name="back" /></RouterLink>
      <h1>Body weight</h1>
    </header>
    <p v-if="!state.bodyweights.length" class="muted">
      Log your weight below, one entry per day. It’s used for pull-up and dip estimates.
    </p>
    <template v-else>
      <LineChart :series="series" :unit="unit" label="Body weight" />
      <div class="rows">
        <div v-for="b in [...state.bodyweights].reverse()" :key="b.id">
          <span class="grow">{{ shortDate(dayTime(b.day)) }}</span>
          <b class="num">{{ showWeight(b.weight, b.unit, unit) }} {{ unit }}</b>
          <button class="iconbtn" :aria-label="`Delete ${shortDate(dayTime(b.day))}`" @click="drop(b)">
            <Icon name="trash" class="muted" />
          </button>
        </div>
      </div>
    </template>
  </main>
  <div v-bottom-bar class="cta stack">
    <Stepper
      v-model="weight"
      :label="unit"
      name="Body weight"
      :step="unit === 'lb' ? 0.5 : 0.1"
    />
    <div class="save">
      <label class="field"><span class="sr">Day</span><input v-model="day" type="date" :max="today()" /></label>
      <button class="btn main" @click="log">Save</button>
    </div>
  </div>
</template>
<style scoped>
.cta { display: grid; }
.save { display: flex; gap: var(--s2); }
.save input { min-height: var(--tap-lg); }
</style>
