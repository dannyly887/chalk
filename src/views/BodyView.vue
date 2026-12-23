<script setup lang="ts">
import { computed, ref } from 'vue'
import { remove, saveBodyWeight, state, toast, today, unit } from '../store'
import { dayTime, shortDate } from '../lib/format'
import { convert, convertLoad, showWeight } from '../lib/units'
import Icon from '../components/Icon.vue'
import LineChart from '../components/LineChart.vue'
import Stepper from '../components/Stepper.vue'

const last = computed(() => state.bodyweights.at(-1))
const day = ref(today())
const start = last.value ? (last.value.unit === unit.value ? last.value.weight : convertLoad(last.value.weight, last.value.unit, unit.value)) : unit.value === 'lb' ? 160 : 75
const weight = ref(start)
const series = computed(() => [{ key: 'body', name: 'Body weight', color: 'var(--both)', points: state.bodyweights.map((b) => ({ t: dayTime(b.day), v: convert(b.weight, b.unit, unit.value) })) }])
async function log() {
  if (!day.value || weight.value <= 0) return
  await saveBodyWeight(day.value, weight.value)
  toast(`Saved ${weight.value} ${unit.value} for ${shortDate(dayTime(day.value))}.`)
}
</script>
<template>
  <main class="page">
    <header class="top"><RouterLink class="iconbtn" to="/progress" aria-label="Back to progress"><Icon name="back" /></RouterLink><h1>Body weight</h1></header>
    <section v-if="state.bodyweights.length" class="card"><LineChart :series="series" :unit="unit" label="Body weight" /></section>
    <p v-else class="muted">Log your weight below. One entry per day.</p>
    <div v-if="state.bodyweights.length" class="rows">
      <div v-for="b in [...state.bodyweights].reverse()" :key="b.id"><span class="grow">{{ shortDate(dayTime(b.day)) }}</span><b class="num">{{ showWeight(b.weight, b.unit, unit) }} {{ unit }}</b><button class="iconbtn" :aria-label="`Delete ${shortDate(dayTime(b.day))}`" @click="remove('bodyweights', b.id); toast('Entry deleted.', 'Undo', () => saveBodyWeight(b.day, convertLoad(b.weight, b.unit, unit)))"><Icon name="trash" class="muted" /></button></div>
    </div>
  </main>
  <div class="cta stack">
    <div class="pair">
      <Stepper
        v-model="weight"
        :label="unit"
        name="Body weight"
        :step="unit === 'lb' ? 0.5 : 0.1"
      /><label class="field">Day<input v-model="day" type="date" :max="today()" /></label>
    </div>
    <button class="btn main wide" @click="log">Save weight</button>
  </div>
</template>
<style scoped>.cta { display: grid; } .pair { align-items: end; }</style>
