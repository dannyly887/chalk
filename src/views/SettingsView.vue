<script setup lang="ts">
import { computed, ref } from 'vue'
import { setUnit, state, unit } from '../store'
import { installPrompt, installed, askInstall } from '../install'
import type { Gym } from '../types'
import BackupSection from '../components/BackupSection.vue'
import GymSheet from '../components/GymSheet.vue'
import Icon from '../components/Icon.vue'
import Segments from '../components/Segments.vue'
import Stepper from '../components/Stepper.vue'
import TargetsSheet from '../components/food/TargetsSheet.vue'
import { fmt } from '../lib/units'

const s = computed(() => state.settings)
const units = computed({ get: () => unit.value, set: setUnit })
const step = computed({ get: () => s.value.step[unit.value], set: (n) => { s.value.step[unit.value] = n } })
const steps = computed(() => (unit.value === 'lb' ? [2.5, 5, 10] : [1, 2.5, 5]).map((n) => ({ value: n, label: `${n} ${unit.value}` })))
/** The gym being edited, or null for a new one. */
const editing = ref<{ gym: Gym | null } | null>(null)
const targeting = ref(false)
const targets = computed(() => [
  s.value.proteinTarget ? `${fmt(s.value.proteinTarget)} g protein` : '',
  s.value.kcalTarget ? `${fmt(s.value.kcalTarget)} calories` : '',
].filter(Boolean).join(', ') || 'None yet')
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
</script>
<template>
  <main class="page">
    <header class="top"><h1>Settings</h1></header>
    <section v-if="!installed" class="stack">
      <h2>Put Chalk on your home screen</h2>
      <button v-if="installPrompt" class="btn main" @click="askInstall">Install Chalk</button>
      <p v-else-if="ios">In Safari, tap Share, then Add to Home Screen.</p>
      <p v-else>Open your browser menu and tap Install app or Add to Home screen.</p>
    </section>

    <h2>Logging</h2>
    <Segments
      v-model="units"
      label="Units"
      :options="[{ value: 'lb', label: 'Pounds (lb)' }, { value: 'kg', label: 'Kilograms (kg)' }]"
    />
    <div class="field">Weight step<Segments v-model="step" label="Weight step" :options="steps" /></div>
    <Stepper
      v-model="s.restSec"
      label="sec rest"
      name="Rest for new exercises, in seconds"
      whole
      :step="15"
      :max="900"
    />
    <div class="rows">
      <label>
        <span class="grow">
          <span>Rest between left and right</span><span class="muted small">Off: rest starts after both sides</span>
        </span>
        <input v-model="s.restBetweenSides" type="checkbox" class="switch" />
      </label>
      <label>
        <span class="grow">Sound when rest ends</span>
        <input v-model="s.sound" type="checkbox" class="switch" />
      </label>
      <label>
        <span class="grow">
          <span>Vibrate when rest ends</span><span v-if="ios" class="muted small">iPhones don’t let web apps vibrate</span>
        </span>
        <input v-model="s.vibrate" type="checkbox" class="switch" />
      </label>
      <label>
        <span class="grow">
          <span>Keep screen on during workouts</span>
          <span class="muted small">The rest alert can’t sound while the phone is locked</span>
        </span>
        <input v-model="s.keepAwake" type="checkbox" class="switch" />
      </label>
    </div>

    <h2>Food</h2>
    <div class="rows">
      <button @click="targeting = true">
        <span class="grow"><span>Daily targets</span><span class="muted small num">{{ targets }}</span></span>
        <Icon name="right" class="muted" />
      </button>
    </div>

    <h2>Gyms</h2>
    <div class="rows">
      <button v-for="g in state.gyms" :key="g.id" @click="editing = { gym: g }">
        <span class="grow"><span>{{ g.name }}</span><span class="muted small">{{ g.equipment.join(', ') }}</span></span>
        <Icon name="right" class="muted" />
      </button>
    </div>
    <button class="btn line" @click="editing = { gym: null }"><Icon name="plus" />New gym</button>

    <BackupSection />
  </main>
  <GymSheet v-if="editing" :gym="editing.gym" @close="editing = null" />
  <TargetsSheet v-if="targeting" @close="targeting = false" />
</template>
