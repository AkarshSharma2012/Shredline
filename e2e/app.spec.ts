import { test, expect, type Page } from '@playwright/test'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { FIX } from './fixtures'

const errors: string[] = []

test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text())
  })
  await page.addInitScript(() => {
    if (!localStorage.getItem('shredline.settings.v1')) localStorage.setItem('shredline.settings.v1', JSON.stringify({ tutorialDone: true, playerTourDone: true }))
  })
})

test.afterEach(() => {
  expect(errors, 'console errors').toEqual([])
})

async function openSong(page: Page, title: string) {
  await page.goto('/')
  await page.getByRole('button', { name: new RegExp(title) }).first().click()
  await expect(page.locator('.loading')).toBeHidden({ timeout: 45_000 })
}

const toolLabel = (page: Page, id: string) => page.locator(`#tool-${id} .lbl`)

test('library lists songs, switches tabs and keeps favourites', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.song')).toHaveCount(6)
  await page.getByRole('button', { name: 'Favourite Night Drive' }).click()
  await page.getByRole('tab', { name: 'Favourites' }).click()
  await expect(page.locator('.song')).toHaveCount(1)
  await page.reload()
  await page.getByRole('tab', { name: 'Favourites' }).click()
  await expect(page.locator('.song .title')).toHaveText('Night Drive')
  await page.getByRole('tab', { name: 'My tabs' }).click()
  await expect(page.getByText('No tabs of your own yet')).toBeVisible()
})

test('first run tour walks through and remembers it is done', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shredline.settings.v1', JSON.stringify({ tutorialDone: false, playerTourDone: true })))
  await page.goto('/')
  await expect(page.locator('.coach .card')).toBeVisible()
  await page.locator('#tour-next').click()
  await page.locator('#tour-next').click()
  await page.locator('#tour-next').click()
  await expect(page.locator('.coach')).toHaveCount(0)
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('shredline.settings.v1')!))
  expect(s.tutorialDone).toBe(true)
})

test('plays a song with the band and keeps notes in time', async ({ page }) => {
  await openSong(page, 'Hall of the Mountain King')
  await expect(page.locator('.tabstrip svg, .tabstrip canvas').first()).toBeVisible()
  await page.locator('#play').click()
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Pause')
  await expect(page.locator('.time')).not.toHaveText(/^0:00 /, { timeout: 20_000 })
  await page.locator('#play').click()
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Play')
  // Scrub to the middle.
  const box = (await page.locator('.scrub').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('.time')).toHaveText(/^0:2\d \/ 0:50$/)
})

test('practice tools: speed, loop, part, mix, labels, scales, view, look', async ({ page }) => {
  await openSong(page, 'Hall of the Mountain King')
  await page.locator('#tool-speed').click()
  await page.getByRole('button', { name: '50%' }).click()
  await page.keyboard.press('Escape')
  await expect(toolLabel(page, 'speed')).toHaveText('50%')

  await page.locator('#tool-loop').click()
  await page.getByRole('button', { name: '2 bars' }).click()
  await page.locator('#loop-go').click()
  await expect(toolLabel(page, 'loop')).toHaveText(/Bars \d+–\d+/)
  await expect(page.locator('.loopband')).toBeVisible()

  await page.locator('#part-btn').click()
  await page.getByRole('button', { name: /Bass/ }).click()
  await expect(page.locator('#part-btn')).toContainText('Bass')

  await page.locator('#tool-mix').click()
  await page.getByRole('button', { name: /Just this part/ }).click()
  await expect(toolLabel(page, 'mix')).toHaveText('Solo')

  await page.locator('#tool-labels').click()
  await page.getByRole('button', { name: 'Fingers' }).click()
  await page.keyboard.press('Escape')
  await expect(toolLabel(page, 'labels')).toHaveText('Fingers')

  await page.locator('#tool-scales').click()
  await page.getByRole('switch').first().check()
  await page.keyboard.press('Escape')
  await expect(toolLabel(page, 'scales')).toHaveText('Scale on')

  await page.locator('#tool-view').click()
  await page.getByRole('button', { name: 'Whole guitar' }).click()
  await page.getByText('Show the tab').click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.tabstrip')).toBeHidden()

  await page.locator('#tool-look').click()
  await page.getByRole('button', { name: 'Gold flake' }).click()
  await page.getByRole('button', { name: /Arena/ }).click()
  await page.getByText('Holiday snow and lights').click()
  await page.keyboard.press('Escape')
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('shredline.settings.v1')!))
  expect(s.look).toMatchObject({ finish: 'gold', stage: 'arena' })
  expect(s.look.effects.snow).toBe(true)
  expect(s.labels).toBe('finger')
  expect(s.camera).toBe('wide')
})

test('pasting a text tab makes a playable song', async ({ page }) => {
  await page.goto('/')
  await page.locator('#paste-tab').click()
  await page.getByLabel('Song name').fill('My riff')
  await page.getByLabel('Tab text').fill('e|------------|\nB|------------|\nG|-------5h7--|\nD|---5/7------|\nA|-0----------|\nE|------------|')
  await page.locator('#paste-go').click()
  await expect(page.locator('.topbar b')).toHaveText('My riff')
  await expect(page.locator('.loading')).toBeHidden({ timeout: 45_000 })
  await page.locator('#back').click()
  await page.getByRole('tab', { name: 'My tabs' }).click()
  await expect(page.locator('.song .title')).toHaveText('My riff')
})

test('paste shows a clear error for text with no tab', async ({ page }) => {
  await page.goto('/')
  await page.locator('#paste-tab').click()
  await page.getByLabel('Tab text').fill('Verse: G C D\nla la la')
  await page.locator('#paste-go').click()
  await expect(page.getByRole('alert')).toContainText('No tab lines found')
})

test('opens Guitar Pro and MIDI files', async ({ page }) => {
  await page.goto('/')
  await page.locator('input[type=file]').first().setInputFiles(join(FIX, 'riff.gp'))
  await expect(page.locator('.topbar b')).toHaveText('Fixture Riff')
  await expect(page.locator('.loading')).toBeHidden({ timeout: 45_000 })
  await page.locator('#back').click()
  await page.locator('input[type=file]').first().setInputFiles(join(FIX, 'riff.mid'))
  await expect(page.locator('.topbar b')).toHaveText('Fixture MIDI')
  await expect(page.locator('.loading')).toBeHidden({ timeout: 45_000 })
  await page.locator('#back').click()
  await page.getByRole('tab', { name: 'My tabs' }).click()
  await expect(page.locator('.song')).toHaveCount(2)
  // Remove one.
  await page.getByRole('button', { name: 'Remove Fixture MIDI' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.locator('.song')).toHaveCount(1)
})

test('learn mode hears the note and moves on', async ({ page }) => {
  await openSong(page, 'First Chords')
  await page.locator('#tool-learn').click()
  const counter = page.locator('.hud .row .num').first()
  await expect(counter).toHaveText(/^1 \/ \d+$/)
  // The fake microphone plays a plucked B2, which is in the G and Em chords.
  await expect(counter).toHaveText(/^([3-9]|\d\d) \/ \d+$/, { timeout: 30_000 })
  await page.locator('#learn-skip').click()
  await page.locator('#learn-hear').click()
  await page.locator('#learn-exit').click()
  await expect(page.locator('.hud')).toHaveCount(0)
})

test('play mode counts in, scores and films a take', async ({ page }) => {
  await openSong(page, 'First Chords')
  await page.locator('#tool-loop').click()
  await page.getByRole('button', { name: '2 bars' }).click()
  await page.locator('#loop-go').click()
  await page.locator('#tool-playmode').click()
  await page.getByText('Film me while I play').click()
  await page.locator('#play-go').click()
  await expect(page.locator('.countin')).toBeVisible()
  await expect(page.locator('.hud')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('dialog', { name: 'Your take' })).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.big-score')).toHaveText(/\d+%/)
  await expect(page.getByRole('button', { name: 'Save video' })).toBeVisible()
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save video' }).click()
  const file = await (await dl).path()
  expect(readFileSync(file).length).toBeGreaterThan(10_000)
})

test('exports an MP4 video in the background', async ({ page }) => {
  test.setTimeout(600_000) // software rendering in CI is slow; a phone GPU renders faster than real time
  await openSong(page, 'First Chords')
  await page.locator('#tool-loop').click()
  await page.getByRole('button', { name: 'This bar' }).click()
  await page.locator('#loop-go').click()
  await page.locator('#tool-export').click()
  await page.getByRole('button', { name: '720p' }).click()
  await page.getByRole('button', { name: '30 fps' }).click()
  await page.locator('#export-go').click()
  await expect(page.locator('.job')).toBeVisible()
  // The app stays usable while it renders.
  await page.locator('#play').click()
  await expect(page.getByText('Video ready')).toBeVisible({ timeout: 560_000 })
  const dl = page.waitForEvent('download')
  await page.locator('#export-save').click()
  const bytes = readFileSync((await (await dl).path())!)
  expect(bytes.subarray(4, 8).toString()).toBe('ftyp')
  expect(bytes.length).toBeGreaterThan(20_000)
})

test('settings open, change and reset', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByText('Left-handed').click()
  let s = await page.evaluate(() => JSON.parse(localStorage.getItem('shredline.settings.v1')!))
  expect(s.lefty).toBe(true)
  await page.getByRole('button', { name: 'Reset settings' }).click()
  s = await page.evaluate(() => JSON.parse(localStorage.getItem('shredline.settings.v1')!))
  expect(s.lefty).toBe(false)
})

test('back from the player returns to the list', async ({ page }) => {
  await openSong(page, 'Night Drive')
  await page.goBack()
  await expect(page.locator('.song')).toHaveCount(6)
})

test('search finds a song, downloads its Guitar Pro tab and plays it', async ({ page }) => {
  const results = `<div class="tab search-tab"><div class="tab-data">
    <a href="/en/tabs/test-band" class="tab-band">Test band</a>
    <a href="/en/tabs/test-band/fixture-riff" class="tab-name">Fixture riff</a></div></div>
    <div class="tab search-tab"><div class="tab-data">
    <a href="/en/tabs/test-band" class="tab-band">Test band</a>
    <a href="/en/tabs/test-band/fixture-riff-2" class="tab-name">Fixture riff 2</a></div></div>`
  const cors = { 'access-control-allow-origin': '*' }
  await page.route('https://gprotab.net/en/search**', (r) => r.fulfill({ status: 200, headers: cors, contentType: 'text/html', body: results }))
  await page.route('https://gprotab.net/en/tabs/**', (r) => r.fulfill({ status: 200, headers: cors, contentType: 'application/octet-stream', body: readFileSync(join(FIX, 'riff.gp')) }))
  await page.goto('/')
  await page.getByLabel('Search for a song').fill('fixture riff')
  await page.keyboard.press('Enter')
  await expect(page.getByText('2 tabs for "fixture riff"')).toBeVisible()
  await expect(page.locator('.tabs')).toBeHidden()
  await page.getByRole('button', { name: /Fixture Riff Test Band · Guitar Pro$/ }).click()
  await expect(page.locator('.topbar b')).toHaveText('Fixture Riff')
  await expect(page.locator('.loading')).toBeHidden({ timeout: 45_000 })
  await page.locator('#back').click()
  // Picking it again opens the saved copy instead of downloading twice.
  await page.getByLabel('Search for a song').fill('')
  await page.getByRole('tab', { name: 'My tabs' }).click()
  await expect(page.locator('.song')).toHaveCount(1)
})

test('search explains when nothing is found', async ({ page }) => {
  await page.route('https://gprotab.net/en/search**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'text/html', body: '<p>nothing</p>' }))
  await page.goto('/')
  await page.getByLabel('Search for a song').fill('zzzz qqqq')
  await page.keyboard.press('Enter')
  await expect(page.getByText(/No tabs found/)).toBeVisible()
})
