// The backdrop photo: kept on the device, shrunk to 1280 px so it fits in local storage.
const KEY = 'shredline.photo.v1'
let img: HTMLImageElement | null = null

export function currentPhoto() {
  return img
}

export function loadPhoto(): Promise<HTMLImageElement | null> {
  const data = localStorage.getItem(KEY)
  if (!data) return Promise.resolve(null)
  return new Promise((resolve) => {
    const i = new Image()
    i.onload = () => resolve((img = i))
    i.onerror = () => resolve(null)
    i.src = data
  })
}

export function savePhoto(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const src = new Image()
    src.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(src.naturalWidth, src.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(src.naturalWidth * scale)
      c.height = Math.round(src.naturalHeight * scale)
      c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
      const url = c.toDataURL('image/jpeg', 0.85)
      try {
        localStorage.setItem(KEY, url)
      } catch {
        /* too big to keep: still use it this session */
      }
      const out = new Image()
      out.onload = () => resolve((img = out))
      out.src = url
      URL.revokeObjectURL(src.src)
    }
    src.onerror = () => reject(new Error('That image could not be opened.'))
    src.src = URL.createObjectURL(file)
  })
}
