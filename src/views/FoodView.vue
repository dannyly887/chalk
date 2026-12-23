<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { logFood, logFoods, removeWithUndo, save, state, toast, today } from '../store'
import { amountText, eaten, lastAmount, total, type Amount } from '../lib/food'
import { dayKey, dayTime, shortDate } from '../lib/format'
import { uuid } from '../lib/ids'
import { fmt } from '../lib/units'
import { vBottomBar } from '../bottomBar'
import type { Food, FoodEntry } from '../types'
import AddFoodSheet from '../components/food/AddFoodSheet.vue'
import AmountSheet from '../components/food/AmountSheet.vue'
import FoodForm from '../components/food/FoodForm.vue'
import PickFoodsSheet from '../components/food/PickFoodsSheet.vue'
import QuickAddSheet from '../components/food/QuickAddSheet.vue'
import TargetsSheet from '../components/food/TargetsSheet.vue'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'

const now = ref(today())
const day = ref(now.value)
/** Left open overnight, "today" moves on. */
function wake() {
  if (now.value === today()) return
  if (day.value === now.value) day.value = today()
  now.value = today()
}
onMounted(() => document.addEventListener('visibilitychange', wake))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', wake))

const shift = (key: string, by: number) => {
  const d = new Date(dayTime(key))
  return dayKey(d.setDate(d.getDate() + by))
}
const before = computed(() => shift(day.value, -1))
const title = computed(() =>
  (day.value === now.value ? 'Today' : day.value === shift(now.value, -1) ? 'Yesterday' : shortDate(dayTime(day.value))))
const on = (key: string) => state.diary.filter((e) => e.day === key)
const entries = computed(() => on(day.value))
const time = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

const meters = computed(() => {
  const sum = total(entries.value)
  return [
    { name: 'protein', g: ' g', has: Math.round(sum.protein), target: state.settings.proteinTarget || 0 },
    { name: 'calories', g: '', has: Math.round(sum.kcal), target: state.settings.kcalTarget || 0 },
  ].map((m) => ({
    ...m,
    left: `${fmt(m.target ? Math.abs(m.target - m.has) : m.has)}${m.g}`,
    word: `${m.name}${!m.target ? '' : m.has > m.target ? ' over' : ' left'}`,
    share: `${m.target ? Math.min(100, (m.has / m.target) * 100) : 0}%`,
  }))
})

/** The one sheet that is open. */
type Open =
  | { is: 'add' | 'quick' | 'copy' | 'combine' | 'targets' }
  | { is: 'amount'; food: Food }
  | { is: 'entry'; entry: FoodEntry }
  | { is: 'form'; food?: Food; name?: string; entry?: FoodEntry }
const open = ref<Open | null>(null)
const close = () => { open.value = null }

function log(food: Food, by: Amount) {
  close()
  void logFood(day.value, food, by)
}
function logQuick(has: { kcal: number; protein: number }) {
  close()
  void logFoods(day.value, [{ name: 'Quick add', serving: '', grams: null, ...has, foodId: null, amount: 1, unit: 'serving' }])
}
function copy(picked: FoodEntry[]) {
  close()
  void logFoods(day.value, picked)
}
function change(entry: FoodEntry, part: Partial<FoodEntry>) {
  close()
  void save('diary', { ...entry, ...part })
}
function drop(entry: FoodEntry) {
  close()
  void removeWithUndo('diary', entry, `${entry.name} removed.`)
}
function dropFood(food: Food) {
  close()
  void removeWithUndo('foods', food, `${food.name} deleted. Days you logged it stay as they are.`)
}
/** One of your own foods, which you can edit. */
const mine = (id: string | null) => state.foods.find((f) => f.id === id)
/** A new food goes on to its amount. An edited one also corrects the entry it was opened from. */
function saved(food: Food, entry?: FoodEntry) {
  if (!entry) { open.value = { is: 'amount', food }; return }
  const { name, serving, grams, kcal, protein } = food
  const by = entry.unit !== 'serving' && !grams ? { amount: 1, unit: 'serving' as const } : {}
  change(entry, { name, serving, grams, kcal, protein, ...by })
}

const mealName = ref('')
async function combine(picked: FoodEntry[]) {
  const name = mealName.value.trim()
  if (!name) return
  close()
  mealName.value = ''
  await save('foods', { id: uuid(), name, serving: '1 serving', grams: null, ...total(picked), updatedAt: 0, deleted: false })
  toast(`${name} saved. Find it under Add food.`)
}
</script>
<template>
  <main class="page">
    <header class="top">
      <h1>{{ title }}</h1>
      <button class="iconbtn" aria-label="Previous day" @click="day = before"><Icon name="back" /></button>
      <button
        class="iconbtn"
        aria-label="Next day"
        :disabled="day === now"
        @click="day = shift(day, 1)"
      >
        <Icon name="right" />
      </button>
    </header>
    <button
      class="meters num"
      aria-label="Change daily targets"
      aria-describedby="meters"
      @click="open = { is: 'targets' }"
    >
      <span id="meters" class="stack">
        <span v-for="m in meters" :key="m.name" class="meter">
          <span><b>{{ m.left }}</b> {{ m.word }}</span>
          <span v-if="m.target" class="muted small">{{ fmt(m.has) }} of {{ fmt(m.target) }}{{ m.g }}</span>
          <span v-if="m.target" class="track"><span :class="{ met: m.g && m.has >= m.target }" :style="{ width: m.share }" /></span>
        </span>
        <span v-if="!meters.some((m) => m.target)" class="set">Set daily targets</span>
      </span>
    </button>

    <div v-if="entries.length" class="rows">
      <button v-for="e in entries" :key="e.id" @click="open = { is: 'entry', entry: e }">
        <span class="grow">
          <span>{{ e.name }}</span>
          <span class="muted small num">{{ [amountText(e), time(e.at)].filter(Boolean).join(', ') }}</span>
        </span>
        <span class="has num">
          <b>{{ fmt(eaten(e).kcal, 0) }} cal</b><span class="muted small">{{ fmt(eaten(e).protein, 0) }} g protein</span>
        </span>
      </button>
    </div>
    <p v-else class="muted">Nothing logged. Tap Add food to start.</p>
    <button v-if="entries.length > 1" class="btn line" @click="open = { is: 'combine' }">Save some as one food</button>
  </main>
  <div v-bottom-bar class="cta"><button class="btn main" @click="open = { is: 'add' }">Add food</button></div>

  <AddFoodSheet
    v-if="open?.is === 'add'"
    :copy-label="day === now ? 'Copy yesterday' : 'Copy day before'"
    @close="close"
    @quick="open = { is: 'quick' }"
    @copy="open = { is: 'copy' }"
    @make="open = { is: 'form', name: $event }"
    @open="open = { is: 'amount', food: $event }"
    @log="log"
  />
  <AmountSheet
    v-else-if="open?.is === 'amount'"
    :food="open.food"
    :start="lastAmount(open.food, state.diary)"
    action="Log"
    @close="close"
    @save="log(open.food, $event)"
  >
    <div v-if="mine(open.food.id)" class="pair">
      <button class="btn line" @click="open = { is: 'form', food: open.food }">Edit food</button>
      <button class="btn line danger" @click="dropFood(open.food)">Delete food</button>
    </div>
  </AmountSheet>
  <template v-else-if="open?.is === 'entry'">
    <component
      :is="open.entry.foodId ? AmountSheet : QuickAddSheet"
      v-bind="open.entry.foodId ? { food: open.entry } : {}"
      :start="open.entry"
      action="Save"
      @close="close"
      @save="change(open.entry, $event)"
    >
      <div :class="{ pair: mine(open.entry.foodId) }" class="stack">
        <button
          v-if="mine(open.entry.foodId)"
          class="btn line"
          @click="open = { is: 'form', food: mine(open.entry.foodId), entry: open.entry }"
        >
          Edit food
        </button>
        <button class="btn line danger" @click="drop(open.entry)">Remove</button>
      </div>
    </component>
  </template>
  <QuickAddSheet
    v-else-if="open?.is === 'quick'"
    action="Log"
    @close="close"
    @save="logQuick"
  />
  <PickFoodsSheet
    v-else-if="open?.is === 'copy'"
    :title="day === now ? 'Copy yesterday' : 'Copy the day before'"
    :entries="on(before)"
    all
    action="Log these"
    :empty="`Nothing was logged on ${shortDate(dayTime(before))}.`"
    @close="close"
    @pick="copy"
  />
  <PickFoodsSheet
    v-else-if="open?.is === 'combine'"
    title="Save as one food"
    :entries="entries"
    :least="2"
    :action="mealName.trim() ? 'Save food' : 'Name it to save'"
    @close="close"
    @pick="combine"
  >
    <p class="muted">Pick what goes together. Next time it’s one tap.</p>
    <label class="field">Name<input
      v-model="mealName"
      maxlength="60"
      placeholder="Usual breakfast"
      autocomplete="off"
    /></label>
  </PickFoodsSheet>
  <Sheet v-else-if="open?.is === 'form'" :title="open.food ? 'Edit food' : 'New food'" @close="close">
    <FoodForm :food="open.food" :name="open.name" @saved="saved($event, open.entry)" />
    <p v-if="open.food" class="muted small">
      {{ open.entry ? 'This entry changes too. Other days stay as they are.' : 'Days you already logged stay as they are.' }}
    </p>
  </Sheet>
  <TargetsSheet v-else-if="open?.is === 'targets'" @close="close" />
</template>
<style scoped>
.meters { text-align: left; }
.meters .stack, .meter { display: grid; gap: var(--s1); }
.meters .stack { gap: var(--s3); }
.meter b { font: 600 var(--t5)/1.2 var(--text); }
.track { height: 6px; background: var(--press); }
.track > span { display: block; height: 100%; background: var(--ink); }
.track > .met { background: var(--done); }
.set {
  min-height: var(--tap); display: flex; align-items: center; font-weight: 600; text-decoration: underline; text-underline-offset: 3px;
}
.has { flex: none; text-align: right; display: grid; }
.has b { font-weight: 600; }
</style>
