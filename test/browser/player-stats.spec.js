import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const weekly = JSON.parse(readFileSync(new URL('../../public/data/players/bears-2026.json', import.meta.url)))
const tracking = JSON.parse(readFileSync(new URL('../../src/bearsTracking.json', import.meta.url)))
const caleb = weekly.players.find(p => p.player_display_name === 'Caleb Williams')
const calebYards = caleb.passing_yards.toLocaleString('en-US')
const calebTrackedCount = Object.keys(tracking.seasons['2026'].Passing[caleb.player_id]).length
const playerPage = '/?team=bears&tab=players&season=2026'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T17:00:00Z'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/espn/**', route => route.fulfill({ json: { team: {}, events: [] } }))
  await page.route('**/api/nfl-player-stats**', route => route.fulfill({ json: weekly }))
  await page.route('https://static.www.nfl.com/**', route => route.abort())
})

test('weekly metrics, comparisons and team leaders select the correct quarterback', async ({ page }) => {
  await page.goto(playerPage)
  const field = page.locator('.pi-name select')
  await expect(field.locator('option:checked')).toHaveText('Caleb Williams')
  const log = page.getByRole('slider', { name: 'Yards by game' })
  await expect(log).toHaveAttribute('aria-valuemax', String(caleb.log.length))
  await log.press('Home')
  await expect(log).toHaveAttribute('aria-valuetext', /Week 1 .*269 yards/)
  await page.getByLabel('Game log range').selectOption('5')
  await expect(log).toHaveAttribute('aria-valuemax', '5')
  await page.getByLabel('Game log metric').selectOption('EPA')
  await expect(page.getByRole('slider', { name: 'Expected points added by game' })).toHaveAttribute('aria-valuemax', '5')
  await page.getByLabel('Compare with').selectOption({ label: 'Case Keenum' })
  await expect(page.locator('.pi-versus')).toContainText('Case Keenum')
  await page.locator('.pi-ranking').getByRole('button', { name: /Tyson Bagent/ }).click()
  await expect(field.locator('option:checked')).toHaveText('Tyson Bagent')
  await expect(page.locator('.pi-kpis')).toContainText('409')
  await expect(page.locator('.pi-track-details')).toContainText('2 of 3 games')
})

test('find, switch category, sort, select a table row, and open the full player file', async ({ page }) => {
  await page.goto(playerPage)
  const search = page.getByRole('searchbox')
  await search.fill('Rome Odun')
  await search.press('Enter')
  await expect(page.getByRole('button', { name: 'Receiving', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.pi-track-main h3')).toHaveText('Yards after catch per reception')
  await page.locator('.pi-track-plot button').first().focus()
  await expect(page.locator('.pi-track-details')).toContainText('Week 3')
  await page.getByRole('button', { name: 'Rushing', exact: true }).click()
  await expect(page.locator('.pi-track-main h3')).toHaveText('Rushing yards')
  const col = page.locator('.pi-table thead').getByRole('button', { name: 'YDS' })
  await col.click()
  await expect(page.getByRole('columnheader', { name: 'YDS' })).toHaveAttribute('aria-sort', 'ascending')
  await page.locator('.pi-table tbody').getByRole('button', { name: /Caleb Williams/ }).click()
  await page.getByRole('button', { name: 'Player profile' }).click()
  const file = page.getByRole('dialog')
  await expect(file).toContainText('Passing')
  await expect(file).toContainText('Rushing')
  await file.getByRole('button', { name: /Open career file/ }).click()
  await expect(file.locator('.career-seasons')).toContainText('2025')
  await page.keyboard.press('Escape')
  await expect(file).not.toBeVisible()
})

test('phone layout, saved fallback, spoiler protection and reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 772 })
  await page.route('**/api/nfl-player-stats**', route => route.fulfill({ status: 404, json: {} }))
  await page.goto(playerPage)
  await expect(page.locator('.pi-source')).toContainText('Saved')
  await expect(page.locator('.pi-trace')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.pi-shape').first()).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.pi-track-plot button')).toHaveCount(calebTrackedCount)
  for (const category of ['Rushing', 'Receiving', 'Defense', 'Kicking', 'Punting']) {
    await page.getByRole('button', { name: category, exact: true }).click()
    await expect(page.locator('.pi-table h3')).toContainText(category)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  }
  await page.locator('.score-switch input').check()
  await expect(page.locator('.pi')).toHaveCount(0)
  await expect(page.locator('#panel-players')).toContainText(/Reveal/i)
})

test('missing weekly history keeps the selected player and shows team ranks', async ({ page }) => {
  const totals = { ...weekly, players: weekly.players.map(player => ({ ...player, log: undefined })) }
  await page.route('**/api/nfl-player-stats**', route => route.fulfill({ json: totals }))
  await page.goto(playerPage)
  await expect(page.locator('.pi-ranks')).toContainText('Team ranks')
  await expect(page.locator('.pi-kpis')).toContainText(calebYards)
  await expect(page.locator('.pi-tracking')).toHaveCount(0)
})
