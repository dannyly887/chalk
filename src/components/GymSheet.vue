<script lang="ts">
/** A new gym that was closed before saving, offered again next time. */
const unfinished: { gym?: Gym } = {}
</script>
<script setup lang="ts">
import { computed, reactive } from 'vue'
import { removeWithUndo, save, state, toast, unit } from '../store'
import { cap } from '../lib/format'
import { uuid } from '../lib/ids'
import { CENTR_3, SELECTTECH_552 } from '../lib/seed'
import { fmt } from '../lib/units'
import { EQUIPMENT, type Equipment, type Gym } from '../types'
import Sheet from './Sheet.vue'
import Stepper from './Stepper.vue'

const props = defineProps<{ gym: Gym | null }>()
const emit = defineEmits<{ close: [] }>()

const blank = (): Gym => ({ id: uuid(), name: '', equipment: [...EQUIPMENT], dumbbells: null, stack: null, updatedAt: 0, deleted: false })
const was = JSON.stringify(props.gym ?? unfinished.gym ?? blank())
const g = reactive<Gym>(JSON.parse(was))

const flip = (e: Equipment) => {
  g.equipment = g.equipment.includes(e) ? g.equipment.filter((x) => x !== e) : [...g.equipment, e]
}
const dumbbells = computed({
  get: () => g.dumbbells?.weights.join(', ') ?? '',
  set: (text) => {
    const weights = [...new Set(text.split(/[\s,]+/).map(Number).filter((n) => n > 0 && Number.isFinite(n)))].sort((a, b) => a - b)
    g.dumbbells = weights.length ? { unit: g.dumbbells?.unit ?? unit.value, weights } : null
  },
})
function keep() {
  unfinished.gym = undefined
  void save('gyms', { ...JSON.parse(JSON.stringify(g)), name: g.name.trim() || 'Gym' })
  emit('close')
}
// Closing the sheet keeps what you changed: edits are saved, and a new gym waits for next time.
function close() {
  if (JSON.stringify(g) === was) return emit('close')
  if (!props.gym) {
    unfinished.gym = JSON.parse(JSON.stringify(g))
    return emit('close')
  }
  const before: Gym = JSON.parse(was)
  keep()
  toast(`Saved changes to ${before.name}.`, 'Undo', () => void save('gyms', before))
}
async function drop() {
  emit('close')
  if (props.gym) await removeWithUndo('gyms', props.gym, `${props.gym.name} deleted.`)
  if (state.settings.gymId === g.id) state.settings.gymId = state.gyms[0]?.id ?? null
}
</script>
<template>
  <Sheet :title="gym ? 'Edit gym' : 'New gym'" @close="close">
    <label class="field">Name<input v-model="g.name" maxlength="40" autocomplete="off" /></label>
    <div class="rows">
      <label v-for="e in EQUIPMENT.filter((x) => x !== 'bodyweight')" :key="e">
        <span class="grow">{{ cap(e) }}</span>
        <input
          type="checkbox"
          class="switch"
          :checked="g.equipment.includes(e)"
          @change="flip(e)"
        />
      </label>
    </div>
    <template v-if="g.equipment.includes('dumbbell')">
      <label class="field">
        Dumbbell weights, {{ g.dumbbells?.unit ?? unit }}
        <input v-model.lazy="dumbbells" inputmode="text" placeholder="Leave empty for any weight" />
      </label>
      <button
        v-if="!g.dumbbells"
        class="btn line"
        @click="g.dumbbells = { unit: 'lb', weights: [...SELECTTECH_552.weights] }"
      >
        Use Bowflex 552 weights
      </button>
    </template>
    <div v-if="g.equipment.includes('cable') || g.equipment.includes('smith')" class="rows">
      <label>
        <span class="grow">
          <span>Enter cables by plate number</span>
          <span v-if="g.stack" class="muted small">
            {{ g.stack.plates }} plates of {{ fmt(g.stack.perPlate) }} {{ g.stack.unit }} on each stack
          </span>
        </span>
        <input
          type="checkbox"
          class="switch"
          :checked="!!g.stack"
          @change="g.stack = g.stack ? null : { ...CENTR_3 }"
        />
      </label>
    </div>
    <template v-if="g.stack">
      <div class="stack">
        <Stepper
          v-model="g.stack.plates"
          label="plates"
          name="Plates on each stack"
          whole
          :min="1"
          :max="100"
        />
        <Stepper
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
      <p class="muted small">
        The add-on is its stamped weight. At 2:1 you feel half: {{ fmt(g.stack.addon / 2) }} {{ g.stack.unit }} a side.
      </p>
    </template>
    <button class="btn main" @click="keep">Save gym</button>
    <button v-if="gym && state.gyms.length > 1" class="btn line danger" @click="drop">Delete gym</button>
  </Sheet>
</template>
