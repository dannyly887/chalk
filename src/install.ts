import { ref } from 'vue'
interface InstallEvent extends Event { prompt(): Promise<void> }
export const installPrompt = ref<InstallEvent | null>(null)
// iPhones only say so in their own property.
const iosInstalled = (navigator as { standalone?: boolean }).standalone === true
export const installed = ref(iosInstalled || matchMedia('(display-mode: standalone)').matches)
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt.value = e as InstallEvent })
window.addEventListener('appinstalled', () => { installed.value = true; installPrompt.value = null })
export async function askInstall() { await installPrompt.value?.prompt(); installPrompt.value = null }
