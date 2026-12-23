import { backupText, markExported, toast } from './store'
import { dayKey } from './lib/format'

export const backupFile = async () =>
  new File([await backupText()], `chalk-backup-${dayKey(Date.now())}.json`, { type: 'application/json' })

/** Downloads a backup of everything on this phone. */
export async function exportBackup() {
  let file: File
  try {
    file = await backupFile()
  } catch (e) {
    console.error(e)
    toast('The backup could not be made. Close other apps and try again.')
    return
  }
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  await markExported()
  toast(`Exported ${file.name}.`)
}
