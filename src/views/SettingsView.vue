<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { backupText, importData, markExported, save, remove, setUnit, state, toast, unit } from '../store'
import { parseBackup, type Backup } from '../lib/backup'
import { ago, cap, dayKey, plural } from '../lib/format'
import { uuid } from '../lib/ids'
import { CENTR_3, SELECTTECH_552 } from '../lib/seed'
import { EQUIPMENT, type Equipment, type Gym } from '../types'
import { fmt } from '../lib/units'
import { installPrompt, installed, askInstall } from '../install'
import Icon from '../components/Icon.vue'
import Segments from '../components/Segments.vue'
import Sheet from '../components/Sheet.vue'
import Stepper from '../components/Stepper.vue'

const s = computed(() => state.settings)
const step = computed({ get: () => s.value.step[unit.value], set: (n) => { s.value.step[unit.value] = n } })
const STEPS = computed(() => (unit.value === 'lb' ? [2.5, 5, 10] : [1, 2.5, 5]).map((n) => ({ value: n, label: `${n} ${unit.value}` })))
const units = computed({ get: () => unit.value, set: setUnit })

// Backup
const fileName = () => `chalk-backup-${dayKey(Date.now())}.json`
const makeFile = async () => new File([await backupText()], fileName(), { type: 'application/json' })
const canShare = ref(false)
onMounted(() => { try { canShare.value = !!navigator.canShare?.({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] }) } catch { /* no sharing */ } })
async function exportFile() {
  const file = await makeFile()
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  await markExported()
  toast(`Exported ${file.name}.`)
}
async function shareFile() {
  try { await navigator.share({ files: [await makeFile()] }); await markExported() } catch (e) { if ((e as Error).name !== 'AbortError') toast('Sharing failed. Use Export instead.') }
}
const incoming = ref<Backup | null>(null)
const problem = ref('')
const sure = ref(false)
const count = (t: 'workouts' | 'routines' | 'exercises' | 'bodyweights') => (incoming.value?.data[t] as { deleted: boolean }[]).filter((r) => !r.deleted).length
const lost = computed(() => {
  const ids = new Set(incoming.value?.data.workouts.filter((w) => !w.deleted).map((w) => w.id))
  return state.workouts.filter((w) => !ids.has(w.id)).length
})
async function choose(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  problem.value = ''
  sure.value = false
  try { incoming.value = parseBackup(await file.text()) } catch (e) { problem.value = (e as Error).message }
  input.value = ''
}
async function bringIn(mode: 'merge' | 'replace') {
  if (mode === 'replace' && !sure.value) { sure.value = true; return }
  const data = incoming.value!.data
  incoming.value = null
  if (await importData(data, mode)) toast(mode === 'merge' ? 'Backup merged.' : 'Backup restored.')
}

// Gyms
const g = ref<Gym | null>(null)
const real = ref(false)
const blank = (): Gym => ({ id: uuid(), name: '', equipment: [...EQUIPMENT], dumbbells: null, stack: null, updatedAt: 0, deleted: false })
let unfinished: Gym | null = null
let was = ''
function openGym(x: Gym | null) {
  was = JSON.stringify(x ?? unfinished ?? blank())
  g.value = reactive(JSON.parse(was))
  real.value = !!x
}
// Closing the sheet keeps what you changed: edits are saved, and a new gym waits for next time.
function closeGym() {
  const now = JSON.stringify(g.value)
  if (now === was) g.value = null
  else if (!real.value) { unfinished = JSON.parse(now); g.value = null } else {
    const before: Gym = JSON.parse(was)
    void saveGym()
    toast(`Saved changes to ${before.name}.`, 'Undo', () => void save('gyms', before))
  }
}
const flip = (e: Equipment) => { g.value!.equipment = g.value!.equipment.includes(e) ? g.value!.equipment.filter((x) => x !== e) : [...g.value!.equipment, e] }
const dumbbells = computed({
  get: () => g.value!.dumbbells?.weights.join(', ') ?? '',
  set: (t) => {
    const w = [...new Set(t.split(/[\s,]+/).map(Number).filter((n) => n > 0 && Number.isFinite(n)))].sort((a, b) => a - b)
    g.value!.dumbbells = w.length ? { unit: g.value!.dumbbells?.unit ?? unit.value, weights: w } : null
  },
})
async function saveGym() {
  const x = g.value!
  x.name = x.name.trim() || 'Gym'
  unfinished = null
  g.value = null
  await save('gyms', JSON.parse(JSON.stringify(x)))
}
async function dropGym() {
  const id = g.value!.id
  g.value = null
  await remove('gyms', id)
  if (s.value.gymId === id) s.value.gymId = state.gyms[0]?.id ?? null
}
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
</script>
<template>
  <main class="page">
    <header class="top"><h1>Settings</h1></header>
    <section v-if="!installed" class="card stack">
      <h3>Put Chalk on your home screen</h3>
      <button v-if="installPrompt" class="btn main" @click="askInstall">Install Chalk</button>
      <p v-else>{{ ios ? 'In Safari, tap Share, then Add to Home Screen.' : 'Open your browser menu and tap Install app or Add to Home screen.' }}</p>
    </section>

    <h2>Logging</h2>
    <Segments v-model="units" label="Units" :options="[{ value: 'lb', label: 'Pounds (lb)' }, { value: 'kg', label: 'Kilograms (kg)' }]" />
    <div class="field">Weight step<Segments v-model="step" label="Weight step" :options="STEPS" /></div>
    <Stepper
      v-model="s.restSec"
      label="sec rest"
      name="Rest for new exercises, in seconds"
      whole
      :step="15"
      :max="900"
    />
    <div class="rows">
      <label><span class="grow"><span>Ask for reps in reserve</span><span class="muted small">Optional on every set</span></span><input v-model="s.trackRir" type="checkbox" class="switch" /></label>
      <label><span class="grow"><span>Rest between left and right</span><span class="muted small">Off: rest starts after both sides</span></span><input v-model="s.restBetweenSides" type="checkbox" class="switch" /></label>
      <label><span class="grow">Sound when rest ends</span><input v-model="s.sound" type="checkbox" class="switch" /></label>
      <label><span class="grow"><span>Vibrate when rest ends</span><span v-if="ios" class="muted small">iPhones don’t let web apps vibrate</span></span><input v-model="s.vibrate" type="checkbox" class="switch" /></label>
      <label><span class="grow"><span>Keep screen on during workouts</span><span class="muted small">The rest alert can’t sound while the phone is locked</span></span><input v-model="s.keepAwake" type="checkbox" class="switch" /></label>
    </div>

    <h2>Gyms</h2>
    <div class="rows"><button v-for="x in state.gyms" :key="x.id" @click="openGym(x)"><span class="grow"><span>{{ x.name }}</span><span class="muted small">{{ x.equipment.join(', ') }}</span></span><Icon name="right" class="muted" /></button></div>
    <button class="btn line" @click="openGym(null)"><Icon name="plus" />New gym</button>

    <h2>Backup</h2>
    <p>Your data lives only on this phone. {{ state.lastExportAt ? `Last exported ${ago(state.lastExportAt)}.` : 'You haven’t exported a backup yet.' }}</p>
    <div class="pair">
      <button class="btn" @click="exportFile">Export JSON</button>
      <label class="btn file">Import JSON<input type="file" accept="application/json,.json" @change="choose" /></label>
    </div>
    <button v-if="canShare" class="btn line" @click="shareFile">Share backup</button>
    <p v-if="problem" class="card danger" role="alert">{{ problem }} Nothing was changed.</p>
  </main>

  <Sheet v-if="incoming" title="Import backup" @close="incoming = null">
    <p>From {{ new Date(incoming.exportedAt).toLocaleDateString('en-US', { dateStyle: 'long' }) }}: {{ plural(count('workouts'), 'workout') }}, {{ plural(count('routines'), 'routine') }}, {{ plural(count('exercises'), 'exercise') }}, {{ plural(count('bodyweights'), 'body weight entry', 'body weight entries') }}.</p>
    <template v-if="state.active"><p>Finish or discard your workout in progress first.</p></template>
    <template v-else>
      <button class="btn main" @click="bringIn('merge')">Merge with my data</button>
      <p class="muted small">Adds what’s missing. Where both have the same thing, the newer one stays.</p>
      <button class="btn line danger" @click="bringIn('replace')">{{ sure ? 'Tap again to replace everything' : 'Replace my data' }}</button>
      <p class="muted small">Makes this phone match the backup, settings included. {{ sure && lost ? `${plural(lost, 'workout')} on this phone ${lost === 1 ? 'isn’t' : 'aren’t'} in the file and will disappear.` : '' }}</p>
    </template>
  </Sheet>

  <Sheet v-if="g" :title="real ? 'Edit gym' : 'New gym'" @close="closeGym">
    <label class="field">Name<input v-model="g.name" maxlength="40" autocomplete="off" /></label>
    <div class="rows">
      <label v-for="e in EQUIPMENT.filter((x) => x !== 'bodyweight')" :key="e"><span class="grow">{{ cap(e) }}</span><input
        type="checkbox"
        class="switch"
        :checked="g.equipment.includes(e)"
        @change="flip(e)"
      /></label>
    </div>
    <label v-if="g.equipment.includes('dumbbell')" class="field">Dumbbell weights, {{ g.dumbbells?.unit ?? unit }}<input v-model.lazy="dumbbells" inputmode="text" placeholder="Leave empty for any weight" /></label>
    <button v-if="g.equipment.includes('dumbbell') && !g.dumbbells" class="btn line" @click="g.dumbbells = { unit: 'lb', weights: [...SELECTTECH_552.weights] }">Use Bowflex 552 weights</button>
    <div v-if="g.equipment.includes('cable') || g.equipment.includes('smith')" class="rows">
      <label><span class="grow"><span>Enter cables by plate number</span><span v-if="g.stack" class="muted small">{{ g.stack.plates }} plates of {{ fmt(g.stack.perPlate) }} {{ g.stack.unit }} on each stack</span></span><input
        type="checkbox"
        class="switch"
        :checked="!!g.stack"
        @change="g.stack = g.stack ? null : { ...CENTR_3 }"
      /></label>
    </div>
    <template v-if="g.stack">
      <div class="pair">
        <Stepper
          v-model="g.stack.plates"
          label="plates"
          name="Plates on each stack"
          whole
          :min="1"
          :max="100"
        /><Stepper
          v-model="g.stack.perPlate"
          :label="`${g.stack.unit} each`"
          name="Weight of one plate"
          :step="2.5"
          :min="0.5"
        />
      </div>
      <Stepper
        v-model="g.stack.addon"
        :label="`${g.stack.unit} add-on`"
        name="Add-on weight for one stack"
        :step="2.5"
      />
      <p class="muted small">The add-on is its stamped weight. At 2:1 you feel half: {{ fmt(g.stack.addon / 2) }} {{ g.stack.unit }} a side.</p>
    </template>
    <button class="btn main" @click="saveGym">Save gym</button>
    <button v-if="real && state.gyms.length > 1" class="btn line danger" @click="dropGym">Delete gym</button>
  </Sheet>
</template>
<style scoped>
.file { position: relative; cursor: pointer; } .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0; } .file:focus-within { outline: 3px solid var(--left); outline-offset: 2px; }
.card.danger { color: var(--danger); font-weight: 500; }
</style>
