<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { finishActive, lifter, toast, unit } from '../../store'
import { stopRest } from '../../rest'
import { plural } from '../../lib/format'
import { summary } from '../../lib/stats'
import { fmt } from '../../lib/units'
import type { Workout } from '../../types'
import Sheet from '../Sheet.vue'

const props = defineProps<{ workout: Workout; allDone: boolean }>()
const emit = defineEmits<{ close: []; discard: []; note: [string] }>()
const router = useRouter()
const totals = computed(() => summary(props.workout, unit.value, lifter))
const saving = ref(false)
const failed = ref(false)

async function finish() {
  saving.value = true
  const done = await finishActive()
  saving.value = false
  failed.value = !done
  if (!done) return
  stopRest()
  await router.replace(`/history/${done.id}`)
  toast('Workout saved.')
}
</script>
<template>
  <Sheet :title="totals.sets ? 'Finish workout?' : 'Nothing logged yet'" @close="emit('close')">
    <template v-if="totals.sets">
      <p>
        {{ plural(totals.sets, 'set') }}, {{ fmt(totals.volume, 0) }} {{ unit }} lifted in total.
        <template v-if="!allDone">Sets you didn’t log are left out.</template>
      </p>
      <label class="field">
        Workout note
        <textarea
          :value="workout.note"
          rows="2"
          maxlength="1000"
          placeholder="How it went"
          @input="emit('note', ($event.target as HTMLTextAreaElement).value)"
        />
      </label>
      <p v-if="failed" class="error" role="alert">Not saved. Your sets are still here. Free up some space on your phone, then try again.</p>
      <button class="btn main" :disabled="saving" @click="finish">Save workout</button>
    </template>
    <p v-else>Log at least one working set to save this workout.</p>
    <button class="btn line danger" @click="emit('discard')">Discard workout</button>
  </Sheet>
</template>
