import { describe, expect, it } from 'vitest'
import { parseResults, rank } from '../src/app/search'

const page = `
<div class="tab search-tab"><img src="/uploads/bands/x.webp" alt="x" /><div class="tab-data">
  <a href="/en/tabs/unknown-tv" class="tab-band">Unknown tv</a>
  <a href="/en/tabs/unknown-tv/smoke-on-the-water" class="tab-name">Smoke on the water</a>
</div></div>
<div class="tab search-tab"><div class="tab-data">
  <a href="/en/tabs/deep-purple" class="tab-band">Deep purple</a>
  <a href="/en/tabs/deep-purple/smoke-on-the-water-2" class="tab-name">Smoke on the water 2</a>
</div></div>
<div class="tab search-tab"><div class="tab-data">
  <a href="/en/tabs/deep-purple" class="tab-band">Deep purple</a>
  <a href="/en/tabs/deep-purple/smoke-on-the-water" class="tab-name">Smoke on the water</a>
</div></div>
<div class="tab search-tab"><div class="tab-data">
  <a href="/en/tabs/deep-purple" class="tab-band">Deep purple</a>
  <a href="/en/tabs/deep-purple/smoke-on-the-water" class="tab-name">Smoke on the water</a>
</div></div>
<div class="tab search-tab"><div class="tab-data">
  <a href="/en/tabs/ac-dc" class="tab-band">AC&amp;DC</a>
  <a href="/en/tabs/ac-dc/back-in-black" class="tab-name">Back in black</a>
</div></div>`

describe('song search', () => {
  it('reads results, versions and drops duplicates', () => {
    const r = parseResults(page)
    expect(r).toHaveLength(4)
    expect(r[1]).toEqual({ artist: 'Deep Purple', title: 'Smoke On The Water', version: 2, path: '/en/tabs/deep-purple/smoke-on-the-water-2' })
    expect(r[3].artist).toBe('AC&DC')
  })

  it('puts the matching artist and first version on top', () => {
    const r = rank(parseResults(page), 'deep purple smoke on the water')
    expect(r[0].path).toBe('/en/tabs/deep-purple/smoke-on-the-water')
    expect(r[1].version).toBe(2)
    expect(r[r.length - 1].artist).toBe('AC&DC')
  })
})
