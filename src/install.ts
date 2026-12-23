import { ref } from 'vue'
interface InstallEvent extends Event { prompt(): Promise<void> }
export const installPrompt = ref<InstallEvent | null>(null)
export const installed = ref(matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt.value = e as InstallEvent })
window.addEventListener('appinstalled', () => { installed.value = true; installPrompt.value = null })
export async function askInstall() { await installPrompt.value?.prompt(); installPrompt.value = null }
