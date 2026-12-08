// Search bar and results on the home screen. Picking a result downloads the Guitar Pro file,
// saves it to My tabs and opens it.
import { h, clear } from './dom'
import { icon } from './icons'
import { toast } from './sheet'
import { searchTabs, downloadTab, SearchError, type TabHit } from '../app/search'
import { importBytes, ImportError } from '../app/importer'
import { songs } from '../app/store'
import { haptic } from '../app/native'

export class SearchView {
  readonly form: HTMLFormElement
  readonly panel: HTMLElement
  private input: HTMLInputElement
  private list: HTMLElement
  private status: HTMLElement
  private busy = false
  private seq = 0

  constructor(
    private onActive: (active: boolean) => void,
    private onOpen: (songId: string) => void,
  ) {
    this.input = h('input', {
      type: 'search',
      id: 'song-search',
      placeholder: 'Search any song or artist',
      'aria-label': 'Search for a song',
      enterkeyhint: 'search',
      autocomplete: 'off',
      spellcheck: 'false',
    }) as HTMLInputElement
    const clearBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Clear search', hidden: true }, icon('close', 18))
    this.form = h('form', { class: 'search', role: 'search' }, icon('search', 18), this.input, clearBtn) as HTMLFormElement
    this.status = h('p', { class: 'search-status', role: 'status', 'aria-live': 'polite' })
    this.list = h('ul', { class: 'songs', role: 'list' })
    this.panel = h('section', { class: 'search-results', hidden: true, 'aria-label': 'Search results' }, this.status, this.list)
    this.form.addEventListener('submit', (e) => {
      e.preventDefault()
      this.input.blur()
      this.run()
    })
    this.input.addEventListener('input', () => {
      clearBtn.hidden = !this.input.value
      if (!this.input.value) this.close()
    })
    clearBtn.addEventListener('click', () => {
      this.input.value = ''
      clearBtn.hidden = true
      this.close()
      this.input.focus()
    })
  }

  close() {
    this.seq++
    this.panel.hidden = true
    clear(this.list)
    this.onActive(false)
  }

  private async run() {
    const q = this.input.value.trim()
    if (!q) return this.close()
    const my = ++this.seq
    this.panel.hidden = false
    this.onActive(true)
    clear(this.list)
    this.status.textContent = `Searching for "${q}"…`
    try {
      const hits = await searchTabs(q)
      if (my !== this.seq) return
      if (!hits.length) {
        this.status.textContent = `No tabs found for "${q}". Try the artist name, or fewer words.`
        return
      }
      this.status.textContent = `${hits.length} tab${hits.length === 1 ? '' : 's'} for "${q}"`
      hits.slice(0, 40).forEach((hit, i) => this.list.append(this.row(hit, i)))
    } catch (e) {
      if (my !== this.seq) return
      this.status.textContent = e instanceof SearchError ? e.message : 'Search failed. Try again.'
    }
  }

  private row(hit: TabHit, i: number) {
    const sub = h('div', { class: 'sub' }, `${hit.artist} · Guitar Pro${hit.version > 1 ? ` · version ${hit.version}` : ''}`)
    const open = h('button', { class: 'open', 'data-path': hit.path }, h('div', { class: 'title' }, hit.title), sub)
    open.addEventListener('click', () => this.pick(hit, sub))
    return h('li', { class: 'song' }, h('span', { class: 'idx num' }, String(i + 1).padStart(2, '0')), open, h('span'), icon('download', 18))
  }

  private async pick(hit: TabHit, sub: HTMLElement) {
    if (this.busy) return
    const source = 'gprotab:' + hit.path
    const existing = (await songs.all()).find((s) => s.source === source)
    if (existing) return this.onOpen('user:' + existing.id)
    this.busy = true
    const before = sub.textContent
    sub.textContent = 'Getting the tab…'
    try {
      const file = await downloadTab(hit)
      const song = await importBytes(file.bytes, file.name, { title: hit.title, artist: hit.artist, source })
      haptic('success')
      toast(`Added "${song.title}" to My tabs`)
      this.onOpen('user:' + song.id)
    } catch (e) {
      sub.textContent = before
      toast(e instanceof SearchError || e instanceof ImportError ? e.message : 'That tab could not be opened. Try another version.', 4500)
    } finally {
      this.busy = false
    }
  }
}
