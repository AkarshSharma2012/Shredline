// Line icons drawn for Shredline on a 24px grid, 1.75px stroke, round joins.
const P: Record<string, string> = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="7" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/>',
  star: '<path d="M12 4.2l2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"/>',
  starOn: '<path d="M12 4.2l2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z" fill="currentColor"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/>',
  loop: '<path d="M5 11V9.5A3.5 3.5 0 018.5 6H18l-2.5-2.5M19 13v1.5a3.5 3.5 0 01-3.5 3.5H6l2.5 2.5"/>',
  speed: '<path d="M4.5 16a7.5 7.5 0 1115 0"/><path d="M12 16l4-5"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M6 11.5a6 6 0 0012 0M12 17.5v3"/>',
  camera: '<path d="M4 8h3l1.5-2h7L17 8h3v10H4z"/><circle cx="12" cy="13" r="3.2"/>',
  film: '<rect x="3.5" y="6" width="12" height="12" rx="1.5"/><path d="M15.5 10.5l5-3v9l-5-3"/>',
  share: '<path d="M12 4v11M8 8l4-4 4 4"/><path d="M6 12v7h12v-7"/>',
  download: '<path d="M12 4v11M8 11l4 4 4-4"/><path d="M5 19h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  file: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4"/>',
  paste: '<rect x="6" y="5" width="12" height="15.5" rx="1.5"/><path d="M9.5 5V3.5h5V5M9 10h6M9 13.5h6M9 17h4"/>',
  ear: '<path d="M7.5 10a4.5 4.5 0 119 0c0 2.6-2.5 3.4-2.5 6a3 3 0 01-5.5 1.6"/><path d="M10.5 10a1.5 1.5 0 013 0"/>',
  skip: '<path d="M6 6l8 6-8 6zM17 6v12"/>',
  parts: '<path d="M4 7l8-3.5L20 7l-8 3.5z"/><path d="M4 12l8 3.5 8-3.5M4 17l8 3.5 8-3.5"/>',
  knob: '<circle cx="12" cy="13" r="6.5"/><path d="M12 13l3-4M5 20.5l1.5-1.5M19 20.5L17.5 19M12 3.5v1.8"/>',
  tag: '<rect x="4" y="5.5" width="16" height="13" rx="2"/><path d="M9.5 9.5l1.5-1v7M14 10.2a1.6 1.6 0 113 .4c0 1.5-3 2.5-3 4.9h3"/>',
  grid: '<path d="M4 5h16M4 9.5h16M4 14h16M4 18.5h16M8 5v13.5M14 5v13.5"/><circle cx="11" cy="11.7" r="1.3" fill="currentColor"/><circle cx="17" cy="16.2" r="1.3" fill="currentColor"/>',
  view: '<path d="M3.5 12S7 6 12 6s8.5 6 8.5 6-3.5 6-8.5 6-8.5-6-8.5-6z"/><circle cx="12" cy="12" r="2.5"/>',
  pick: '<path d="M12 21c-3-3.2-7-8.7-7-12.3C5 5.6 8.2 3.5 12 3.5s7 2.1 7 5.2C19 12.3 15 17.8 12 21z"/>',
  learn: '<path d="M4 9l8-4 8 4-8 4z"/><path d="M8 11v4.5c1.2 1.2 2.6 1.8 4 1.8s2.8-.6 4-1.8V11M20 9v5"/>',
  target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  restart: '<path d="M5 12a7 7 0 107-7H8.5"/><path d="M10.5 2.5L8 5l2.5 2.5"/>',
  metronome: '<path d="M9 3.5h6l3.5 17h-13z"/><path d="M12 15l5-8"/>',
  music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
}

export function icon(name: keyof typeof P | string, size = 22) {
  const span = document.createElement('span')
  span.className = 'icon'
  span.setAttribute('aria-hidden', 'true')
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${P[name] ?? ''}</svg>`
  return span
}

/** The app mark: a pick with a fret line through it. */
export const MARK = `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path d="M16 29c-4.4-4.6-10-12.4-10-17.6C6 6.9 10.5 4 16 4s10 2.9 10 7.4C26 16.6 20.4 24.4 16 29z" fill="#ff4d1f"/><path d="M8.5 12.5h15" stroke="#120804" stroke-width="2.2" stroke-linecap="round"/><path d="M12 17.5h8" stroke="#120804" stroke-width="2.2" stroke-linecap="round"/></svg>`
