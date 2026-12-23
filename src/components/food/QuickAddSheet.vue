<script setup lang="ts">
import { computed, ref } from 'vue'
import { fmt, stepTo } from '../../lib/units'
import NumberPad from '../NumberPad.vue'
import Sheet from '../Sheet.vue'

/** Calories and protein with no food behind them. */
type Has = { kcal: number; protein: number }
const props = defineProps<{ start?: Has; action: string }>()
const emit = defineEmits<{ close: []; save: [Has] }>()

const has = ref<Has>({ kcal: props.start?.kcal ?? 0, protein: props.start?.protein ?? 0 })
const field = ref<keyof Has>('kcal')
const draft = ref<string | null>(null)
const fields = [{ key: 'kcal', name: 'Calories', step: 10 }, { key: 'protein', name: 'Protein, g', step: 5 }] as const
const now = computed(() => fields[field.value === 'kcal' ? 0 : 1])
const empty = computed(() => !has.value.kcal && !has.value.protein)
function pick(key: keyof Has) {
  field.value = key
  draft.value = null
}
</script>
<template>
  <Sheet title="Quick add" @close="emit('close')">
    <div class="pair">
      <div v-for="f in fields" :key="f.key" class="one">
        <span class="muted small">{{ f.name }}</span>
        <button
          class="cell num"
          :aria-pressed="field === f.key"
          :aria-label="`${f.name}, ${fmt(has[f.key])}`"
          @click="pick(f.key)"
        >
          {{ (field === f.key && draft) || fmt(has[f.key]) }}
        </button>
      </div>
    </div>
    <NumberPad
      v-model:draft="draft"
      :name="now.name"
      :value="has[field]"
      :max="9999"
      whole
      zero
      :up="(n) => stepTo(n, now.step, 1)"
      :down="(n) => stepTo(n, now.step, -1)"
      @set="has[field] = $event"
    >
      <button
        v-if="empty || (field === 'kcal' && !start && !has.protein)"
        class="btn main"
        :disabled="empty"
        @click="pick('protein')"
      >
        Next
      </button>
      <button v-else class="btn main" @click="emit('save', has)">{{ action }}</button>
    </NumberPad>
    <slot />
  </Sheet>
</template>
<style scoped>
.one { display: grid; text-align: center; }
</style>
