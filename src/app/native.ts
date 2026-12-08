// Thin layer over Capacitor so the same code runs in the APK and in a browser.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { StatusBar, Style } from '@capacitor/status-bar'
import { App } from '@capacitor/app'
import { settings } from './store'

export const isNative = Capacitor.isNativePlatform()

export interface SharedItem {
  name?: string
  mime?: string
  text?: string
  base64?: string
}

interface ShareInPlugin {
  getPending(): Promise<{ items: SharedItem[] }>
  addListener(ev: 'shared', cb: (e: { items: SharedItem[] }) => void): Promise<PluginListenerHandle>
  saveToGallery(opts: { path: string; name: string; mime: string }): Promise<{ uri: string }>
  openAppSettings(): Promise<void>
}

const ShareIn = registerPlugin<ShareInPlugin>('ShareIn')

export async function initNative(onShared: (items: SharedItem[]) => void, onBack: () => boolean) {
  if (!isNative) return
  try {
    await StatusBar.setStyle({ style: Style.Dark })
    await StatusBar.setBackgroundColor({ color: '#0b0b0c' })
  } catch {
    /* older Android: status bar stays default */
  }
  App.addListener('backButton', () => {
    if (!onBack()) App.minimizeApp()
  })
  ShareIn.addListener('shared', (e) => onShared(e.items))
  const pending = await ShareIn.getPending().catch(() => ({ items: [] }))
  if (pending.items.length) onShared(pending.items)
}

export function haptic(kind: 'tick' | 'hit' | 'success' = 'tick') {
  if (!settings.haptics) return
  if (isNative) {
    Haptics.impact({ style: kind === 'tick' ? ImpactStyle.Light : kind === 'hit' ? ImpactStyle.Medium : ImpactStyle.Heavy }).catch(() => {})
  } else if ('vibrate' in navigator) {
    navigator.vibrate?.(kind === 'tick' ? 6 : 14)
  }
}

export async function openAppSettings() {
  if (isNative) await ShareIn.openAppSettings().catch(() => {})
}

function toBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Writes a file to the app cache (native) and returns its URI, in 3 MB pieces. */
async function writeCache(bytes: Uint8Array, name: string) {
  const path = `exports/${name}`
  const chunk = 3 * 1024 * 1024
  await Filesystem.writeFile({ path, directory: Directory.Cache, data: toBase64(bytes.subarray(0, chunk)), recursive: true })
  for (let i = chunk; i < bytes.length; i += chunk) {
    await Filesystem.appendFile({ path, directory: Directory.Cache, data: toBase64(bytes.subarray(i, i + chunk)) })
  }
  return (await Filesystem.getUri({ path, directory: Directory.Cache })).uri
}

/** Saves a video to the phone's Movies/Shredline folder, or downloads it in a browser. */
export async function saveVideo(bytes: Uint8Array, name: string, mime: string): Promise<string> {
  if (isNative) {
    const uri = await writeCache(bytes, name)
    await ShareIn.saveToGallery({ path: uri, name, mime })
    return 'Saved to Movies/Shredline'
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return 'Downloaded'
}

export async function shareVideo(bytes: Uint8Array, name: string, mime: string) {
  if (isNative) {
    const uri = await writeCache(bytes, name)
    await Share.share({ files: [uri], title: name })
    return
  }
  const file = new File([bytes as BlobPart], name, { type: mime })
  if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name })
  else await saveVideo(bytes, name, mime)
}

/** Fetches a shared link. In the APK, Capacitor's native HTTP gets around browser CORS. */
export async function fetchShared(url: string): Promise<{ bytes: Uint8Array; type: string }> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`The page answered ${res.status}.`)
  return { bytes: new Uint8Array(await res.arrayBuffer()), type: res.headers.get('content-type') ?? '' }
}
