// Home screen: the setlist of built-in songs, your imported tabs, and favourites.
import { h, clear } from './dom'
import { icon, MARK } from './icons'
import { BUILTIN } from '../songs'
import { settings, songs, toggleFavourite, isFavourite, type StoredSong } from '../app/store'
import { haptic } from '../app/native'
import { openSheet, toast } from './sheet'
import { SearchView } from './searchview'

export interface SongRef {
  id: string
  title: string
  artist: string
  sub: string
}

type Tab = 'setlist' | 'mine' | 'favs'

export class Library {
  readonly el: HTMLElement
  private list: HTMLElement
  private tab: Tab = 'setlist'
  private mine: StoredSong[] = []

  constructor(
    private actions: {
      open: (id: string) => void
      openFile: () => void
      paste: () => void
      settings: () => void
    },
  ) {
    const tabs = (['setlist', 'mine', 'favs'] as Tab[]).map((t) =>
      h('button', { class: 'tab', role: 'tab', 'aria-selected': String(t === this.tab), 'data-tab': t, onclick: () => this.setTab(t) }, { setlist: 'Setlist', mine: 'My tabs', favs: 'Favourites' }[t]),
    )
    this.list = h('ul', { class: 'songs', role: 'list' })
    const nav = h('nav', { class: 'tabs', role: 'tablist' }, ...tabs)
    const search = new SearchView(
      (active) => {
        nav.hidden = active
        this.list.hidden = active
      },
      (id) => {
        this.refresh()
        actions.open(id)
      },
    )
    this.el = h(
      'div',
      { class: 'library' },
      h(
        'header',
        { class: 'lib-head' },
        h('div', { class: 'brand', html: MARK + '<span class="wordmark">SHREDLINE</span>' }),
        h('button', { class: 'icon-btn', 'aria-label': 'Settings', id: 'settings-btn', onclick: () => actions.settings() }, icon('gear')),
      ),
      search.form,
      nav,
      this.list,
      search.panel,
      h(
        'footer',
        { class: 'lib-foot' },
        h('button', { class: 'btn', id: 'open-file', onclick: () => actions.openFile() }, icon('file', 20), 'Open a file'),
        h('button', { class: 'btn', id: 'paste-tab', onclick: () => actions.paste() }, icon('paste', 20), 'Paste a tab'),
      ),
    )
    this.refresh()
  }

  setTab(t: Tab) {
    this.tab = t
    for (const b of this.el.querySelectorAll('.tab')) b.setAttribute('aria-selected', String((b as HTMLElement).dataset.tab === t))
    this.render()
  }

  async refresh() {
    try {
      this.mine = await songs.all()
    } catch {
      this.mine = []
    }
    this.render()
  }

  private rows(): SongRef[] {
    const built = BUILTIN.map((s) => ({ id: 'builtin:' + s.id, title: s.title, artist: s.artist, sub: `${s.artist} · ${s.level}` }))
    const mine = this.mine.map((s) => ({
      id: 'user:' + s.id,
      title: s.title,
      artist: s.artist,
      sub: [s.artist, { gp: 'Guitar Pro', midi: 'MIDI', text: 'Text tab' }[s.kind]].filter(Boolean).join(' · '),
    }))
    if (this.tab === 'setlist') return built
    if (this.tab === 'mine') return mine
    return [...built, ...mine].filter((r) => isFavourite(r.id))
  }

  private render() {
    clear(this.list)
    const rows = this.rows()
    if (!rows.length) {
      this.list.append(this.emptyState())
      return
    }
    rows.forEach((r, i) => {
      const best = settings.progress[r.id]?.best
      const fav = h('button', { class: 'icon-btn fav' + (isFavourite(r.id) ? ' on' : ''), 'aria-label': `Favourite ${r.title}`, 'aria-pressed': String(isFavourite(r.id)) }, icon(isFavourite(r.id) ? 'starOn' : 'star', 20))
      fav.addEventListener('click', () => {
        const on = toggleFavourite(r.id)
        haptic()
        fav.classList.toggle('on', on)
        fav.setAttribute('aria-pressed', String(on))
        fav.replaceChildren(icon(on ? 'starOn' : 'star', 20))
        if (this.tab === 'favs') this.render()
      })
      const extra = r.id.startsWith('user:')
        ? h('button', { class: 'icon-btn', 'aria-label': `Remove ${r.title}`, onclick: () => this.confirmRemove(r) }, icon('trash', 20))
        : best
          ? h('span', { class: 'best num', title: 'Best Play mode score' }, `${best}%`)
          : h('span')
      this.list.append(
        h(
          'li',
          { class: 'song' },
          h('span', { class: 'idx num' }, String(i + 1).padStart(2, '0')),
          h('button', { class: 'open', onclick: () => this.actions.open(r.id) }, h('div', { class: 'title' }, r.title), h('div', { class: 'sub' }, r.sub)),
          extra,
          fav,
        ),
      )
    })
  }

  private confirmRemove(r: SongRef) {
    openSheet('Remove tab', (close) =>
      h(
        'div',
        {},
        h('p', { class: 'hint' }, `Remove "${r.title}" from this phone? The original file stays wherever it came from.`),
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn grow', onclick: close }, 'Keep'),
          h(
            'button',
            {
              class: 'btn grow danger',
              onclick: async () => {
                await songs.remove(r.id.slice(5))
                close()
                toast('Removed')
                this.refresh()
              },
            },
            'Remove',
          ),
        ),
      ),
    )
  }

  private emptyState() {
    if (this.tab === 'favs')
      return h('li', { class: 'empty' }, h('h2', {}, 'No favourites yet'), h('p', {}, 'Tap the star on any song to keep it here.'))
    return h(
      'li',
      { class: 'empty' },
      h('h2', {}, 'No tabs of your own yet'),
      h('p', {}, 'Open a Guitar Pro or MIDI file, paste a text tab, or share a tab file or page to Shredline from your browser. Your tabs stay on this device.'),
    )
  }
}
