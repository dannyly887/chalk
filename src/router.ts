import { createRouter, createWebHashHistory } from 'vue-router'
import { closeTopSheet, sheetOpen } from './sheets'
import TrainView from './views/TrainView.vue'
import RoutineView from './views/RoutineView.vue'
import WorkoutView from './views/WorkoutView.vue'
import FoodView from './views/FoodView.vue'
import HistoryView from './views/HistoryView.vue'
import SessionView from './views/SessionView.vue'
import ProgressView from './views/ProgressView.vue'
import ExerciseView from './views/ExerciseView.vue'
import BodyView from './views/BodyView.vue'
import SettingsView from './views/SettingsView.vue'

// Must be added before the router's own listener.
let popping = false
window.addEventListener('popstate', () => {
  popping = true
  setTimeout(() => { popping = false })
})

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: TrainView, meta: { tab: 'train' } },
    { path: '/routine/:id', component: RoutineView, props: true, meta: { tab: 'train' } },
    { path: '/workout', component: WorkoutView, meta: { full: true } },
    { path: '/food', component: FoodView, meta: { tab: 'food' } },
    { path: '/history', component: HistoryView, meta: { tab: 'history' } },
    { path: '/history/:id', component: SessionView, props: true, meta: { tab: 'history' } },
    { path: '/progress', component: ProgressView, meta: { tab: 'progress' } },
    { path: '/exercise/:id', component: ExerciseView, props: true, meta: { tab: 'progress' } },
    { path: '/body', component: BodyView, meta: { tab: 'progress' } },
    { path: '/settings', component: SettingsView, meta: { tab: 'settings' } },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
})

// The phone's back button closes an open sheet first.
router.beforeEach(() => {
  if (popping && sheetOpen()) {
    closeTopSheet()
    return false
  }
})
