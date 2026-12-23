<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { importData, markExported, state, toast } from '../store'
import { backupFile, exportBackup } from '../backupFile'
import { parseBackup, type Backup } from '../lib/backup'
import { ago, plural } from '../lib/format'
import Sheet from './Sheet.vue'

const canShare = ref(false)
onMounted(() => {
  canShare.value = !!navigator.canShare?.({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] })
})
async function shareFile() {
  try {
    await navigator.share({ files: [await backupFile()] })
    await markExported()
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast('Sharing failed. Use Export instead.')
  }
}

const incoming = ref<Backup | null>(null)
const problem = ref('')
const sure = ref(false)
const contents = computed(() => {
  const data = incoming.value?.data
  if (!data) return ''
  const live = (rows: { deleted: boolean }[]) => rows.filter((r) => !r.deleted).length
  return [
    plural(live(data.workouts), 'workout'),
    plural(live(data.routines), 'routine'),
    plural(live(data.exercises), 'exercise'),
    plural(live(data.bodyweights), 'body weight entry', 'body weight entries'),
    plural(live(data.diary), 'food entry', 'food entries'),
  ].join(', ')
})
/** Workouts and food here that replacing would delete. */
const lost = computed(() => {
  const gone = (here: { id: string }[], there: { id: string; deleted: boolean }[] = []) => {
    const ids = new Set(there.filter((r) => !r.deleted).map((r) => r.id))
    return here.filter((r) => !ids.has(r.id)).length
  }
  const workouts = gone(state.workouts, incoming.value?.data.workouts)
  const food = gone(state.diary, incoming.value?.data.diary)
  return [workouts && plural(workouts, 'workout'), food && plural(food, 'food entry', 'food entries')].filter(Boolean).join(' and ')
})
async function choose(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  problem.value = ''
  sure.value = false
  try {
    incoming.value = parseBackup(await file.text())
  } catch (e) {
    problem.value = (e as Error).message
  }
  input.value = ''
}
async function bringIn(mode: 'merge' | 'replace') {
  if (!incoming.value) return
  if (mode === 'replace' && !sure.value) {
    sure.value = true
    return
  }
  const { data } = incoming.value
  incoming.value = null
  if (await importData(data, mode)) toast(mode === 'merge' ? 'Backup merged.' : 'Backup restored.')
}
</script>
<template>
  <h2>Backup</h2>
  <p>
    Your data lives only on this phone.
    {{ state.lastExportAt ? `Last exported ${ago(state.lastExportAt)}.` : 'You haven’t exported a backup yet.' }}
  </p>
  <p v-if="state.active">Your workout in progress isn’t included until you finish it.</p>
  <div class="pair">
    <button class="btn" @click="exportBackup">Export JSON</button>
    <label class="btn file">Import JSON<input type="file" accept="application/json,.json" @change="choose" /></label>
  </div>
  <button v-if="canShare" class="btn line" @click="shareFile">Share backup</button>
  <p v-if="problem" class="error" role="alert">{{ problem }} Nothing was changed.</p>

  <Sheet v-if="incoming" title="Import backup" @close="incoming = null">
    <p>From {{ new Date(incoming.exportedAt).toLocaleDateString('en-US', { dateStyle: 'long' }) }}: {{ contents }}.</p>
    <p v-if="state.active">Finish or discard your workout in progress first.</p>
    <template v-else>
      <button class="btn main" @click="bringIn('merge')">Merge with my data</button>
      <p class="muted small">Adds what’s missing. Where both have the same thing, the newer one stays.</p>
      <button class="btn line danger" @click="bringIn('replace')">
        {{ sure ? 'Tap again to replace everything' : 'Replace my data' }}
      </button>
      <p class="muted small">
        Makes this phone match the backup, settings included.
        <template v-if="sure && lost">
          Not in the file, so deleted from this phone: {{ lost }}.
        </template>
      </p>
    </template>
  </Sheet>
</template>
<style scoped>
.file { position: relative; cursor: pointer; }
.file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0; }
.file:focus-within { outline: 3px solid var(--left); outline-offset: 2px; }
</style>
