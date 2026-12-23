<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import { clearToast, state } from './store'
import Icon from './components/Icon.vue'
import RestBar from './components/RestBar.vue'

const route = useRoute()
const { needRefresh, updateServiceWorker } = useRegisterSW()
const tabs = [
  { key: 'train', to: '/', label: 'Train', icon: 'barbell' },
  { key: 'food', to: '/food', label: 'Food', icon: 'food' },
  { key: 'history', to: '/history', label: 'History', icon: 'list' },
  { key: 'progress', to: '/progress', label: 'Progress', icon: 'chart' },
  { key: 'settings', to: '/settings', label: 'Settings', icon: 'gear' },
]
const full = computed(() => !!route.meta.full)
function act() {
  const run = state.toast?.run
  clearToast()
  run?.()
}
</script>

<template>
  <main v-if="state.error" class="page"><h1>Storage is blocked</h1><p>{{ state.error }}</p></main>
  <template v-else>
    <RouterView />
    <div class="toasts" role="status" aria-live="polite">
      <div v-if="state.toast" :key="state.toast.id" class="toast">
        <span>{{ state.toast.text }}</span>
        <button v-if="state.toast.action" @click="act">{{ state.toast.action }}</button>
      </div>
      <div v-else-if="needRefresh && !full" class="toast">
        <span>A new version is ready.</span>
        <button @click="needRefresh = false">Later</button>
        <button @click="updateServiceWorker()">Update</button>
      </div>
    </div>
    <footer v-if="!full" class="foot">
      <RouterLink v-if="state.active" to="/workout" class="resume">
        <span class="resume-name">{{ state.active.name }}</span>
        <RestBar v-if="state.rest" compact />
        <b>Resume</b>
      </RouterLink>
      <nav class="tabs" aria-label="Main">
        <RouterLink
          v-for="t in tabs"
          :key="t.key"
          :to="t.to"
          :class="{ on: route.meta.tab === t.key }"
          :aria-current="route.meta.tab === t.key ? 'page' : undefined"
        >
          <Icon :name="t.icon" /><span>{{ t.label }}</span>
        </RouterLink>
      </nav>
    </footer>
  </template>
</template>
