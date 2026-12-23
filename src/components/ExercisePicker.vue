<script setup lang="ts">
import { computed, ref } from 'vue'
import { MUSCLES, type Exercise, type Muscle } from '../types'
import { gym, gymHas, liveExercises } from '../store'
import { cap } from '../lib/format'
import Sheet from './Sheet.vue'
import Icon from './Icon.vue'
import ExerciseForm from './ExerciseForm.vue'

const props = defineProps<{ title: string; multi?: boolean; exclude?: string; sections?: { title: string; items: Exercise[] }[] }>()
const emit = defineEmits<{ close: []; pick: [string[]] }>()

const q = ref('')
const muscle = ref<Muscle | null>(null)
const everything = ref(false)
const creating = ref(false)
const chosen = ref<string[]>([])

const matches = computed(() => {
  const words = q.value.toLowerCase().split(/\s+/).filter(Boolean)
  return liveExercises.value.filter((e) => {
    const hay = `${e.name} ${e.muscle} ${e.equipment}`.toLowerCase().replace(/-/g, ' ')
    return e.id !== props.exclude && (!muscle.value || e.muscle === muscle.value) && words.every((w) => hay.includes(w.replace(/-/g, ' ')))
  })
})
const fits = computed(() => matches.value.filter((e) => gymHas(e)))
const hidden = computed(() => matches.value.length - fits.value.length)
const lists = computed(() => {
  if (props.sections && !q.value.trim() && !muscle.value) return props.sections.filter((s) => s.items.length)
  return [{ title: '', items: everything.value ? matches.value : fits.value }]
})
function tap(id: string) {
  if (!props.multi) return emit('pick', [id])
  chosen.value = chosen.value.includes(id) ? chosen.value.filter((x) => x !== id) : [...chosen.value, id]
}
function created(e: Exercise) {
  creating.value = false
  q.value = ''
  tap(e.id)
}
</script>
<template>
  <Sheet :title="creating ? 'New exercise' : title" tall @close="creating ? (creating = false) : emit('close')">
    <ExerciseForm
      v-if="creating"
      :name="cap(q.trim())"
      :muscle="muscle"
      @saved="created"
    />
    <template v-else>
      <slot />
      <input
        v-model="q"
        class="search"
        type="search"
        placeholder="Search exercises"
        aria-label="Search exercises"
        autocomplete="off"
      />
      <div class="chips">
        <button
          v-for="m in MUSCLES"
          :key="m"
          class="chip"
          :aria-pressed="muscle === m"
          @click="muscle = muscle === m ? null : m"
        >
          {{ cap(m) }}
        </button>
      </div>
      <section v-for="s in lists" :key="s.title" class="stack">
        <h3 v-if="s.title">{{ s.title }}</h3>
        <div v-if="s.items.length" class="rows">
          <button
            v-for="e in s.items"
            :key="e.id"
            :aria-pressed="multi ? chosen.includes(e.id) : undefined"
            @click="tap(e.id)"
          >
            <span class="grow"><span>{{ e.name }}</span><span class="muted small">{{ cap(e.muscle) }}, {{ e.equipment }}<template v-if="e.unilateral">, left and right</template></span></span>
            <Icon v-if="multi" :name="chosen.includes(e.id) ? 'check' : 'plus'" :class="{ muted: !chosen.includes(e.id) }" />
          </button>
        </div>
        <p v-else class="muted">No exercise matches at {{ gym?.name ?? 'this gym' }}.</p>
      </section>
      <button v-if="hidden && !everything && (lists[0]?.title === '' || !lists.length)" class="btn line" @click="everything = true">Show {{ hidden }} that {{ gym?.name }} has no gear for</button>
      <button class="btn line" @click="creating = true"><Icon name="plus" />New exercise{{ q.trim() ? `: ${cap(q.trim())}` : '' }}</button>
    </template>
    <template v-if="multi && chosen.length && !creating" #foot>
      <button class="btn main" @click="emit('pick', chosen)">Add {{ chosen.length }} {{ chosen.length === 1 ? 'exercise' : 'exercises' }}</button>
    </template>
  </Sheet>
</template>
