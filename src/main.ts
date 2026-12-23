import { createApp } from 'vue'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import './install'
import App from './App.vue'
import { router } from './router'
import { init } from './store'
import { initTimers } from './rest'

void init().then(() => {
  initTimers()
  createApp(App).use(router).mount('#app')
})
