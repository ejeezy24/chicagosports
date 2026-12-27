import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { teamByKey } from '../../src/teams.js'

const season = snapshotFor(teamByKey('bears'), 2026).filter(game => game.week <= 13)
const passing2026 = JSON.parse(readFileSync(new URL('../../src/passing.json', import.meta.url))).seasons['2026']
const week5Expected = name => passing2026.find(w => w.week === 5 && w.name === name).expected.toFixed(1) + '%'
const now = new Date('2026-12-13T18:00:00Z')

async function visit(page, games = season) {
  await page.clock.install({ time: now })
  await page.route('**/espn/**', route => route.fulfill({
    json: route.request().url().includes('/schedule?') ? { games } : { events: [] },
  }))
  await page.route('**/i/teamlogos/**', route => route.abort())
  await page.goto('/?team=bears&season=2026&tab=overview')
  await expect(page.locator('.bears-week')).toHaveCount(games.length)
  const panel = page.locator('.pass-card')
  return {
    panel,
    tracking: page.locator('.qb-card'),
    select: panel.getByRole('combobox', { name: 'Passing game and quarterback' }),
    slider: panel.getByRole('slider', { name: 'Charted throw' }),
  }
}

test('Week 5 quarterbacks share a game but keep distinct throws and tracking stats', async ({ page }) => {
  const { panel, tracking, select, slider } = await visit(page)
  await expect(select.getByRole('option', { name: /Wk 5 · GB/ })).toHaveCount(2)
  await select.selectOption({ label: 'Wk 5 · GB · Tyson Bagent' })
  await expect(tracking.getByRole('heading', { name: 'Tyson Bagent' })).toBeVisible()
  await expect(tracking).toContainText('12/21 · 87 YDS · 0 TD · 2 INT')
  await expect(tracking.locator('.qb-bars b')).toHaveText(['57.1%', week5Expected('Tyson Bagent')])
  await expect(slider).toHaveAttribute('aria-valuemax', '21')
  await expect(slider).toHaveAttribute('aria-valuetext', /Q3 00:41 · Intercepted/)
  await expect(panel.locator('.pass-spot [data-result=INT]')).toHaveCount(2)
  await select.selectOption({ label: 'Wk 5 · GB · Case Keenum' })
  await expect(tracking.getByRole('heading', { name: 'Case Keenum' })).toBeVisible()
  await expect(tracking).toContainText('11/19 · 108 YDS · 0 TD · 1 INT')
  await expect(tracking.locator('.qb-bars b')).toHaveText(['57.9%', week5Expected('Case Keenum')])
  await expect(slider).toHaveAttribute('aria-valuenow', '19')
  await expect(slider).toHaveAttribute('aria-valuetext', /Q4 01:10 · Incomplete/)
  await expect(panel.locator('.pass-spot [data-result=INT]')).toHaveCount(1)
  await expect(tracking.locator('.qb-strip [data-picked=true]')).toHaveCount(4)
})

test('zones distinguish empty lanes from actual attempts and update for each passer', async ({ page }) => {
  const { panel, slider, select } = await visit(page)
  await panel.getByRole('button', { name: 'Zones' }).click()
  await expect(slider).toHaveCount(0)
  await expect(panel.locator('.zone-grid button')).toHaveCount(12)
  await expect(panel.getByRole('button', { name: 'Left 20+ air yards, no throws' })).toBeDisabled()
  const right = panel.getByRole('button', { name: 'Right 20+ air yards, +2.86 EPA per throw, 3 of 4 complete' })
  await right.click()
  await expect(right).toHaveAttribute('aria-pressed', 'true')
  await expect(panel.locator('.throw-details')).toContainText('3 of 4 complete · +2.86 EPA per throw')
  await select.selectOption({ label: 'Wk 5 · GB · Case Keenum' })
  await panel.getByRole('button', { name: 'Middle 0–9 air yards, -0.20 EPA per throw, 6 of 8 complete' }).click()
  await expect(panel.locator('.throw-details')).toContainText('6 of 8 complete · -0.20 EPA per throw')
  await panel.getByRole('button', { name: 'Throws', exact: true }).click()
  await expect(slider).toHaveAttribute('aria-valuemax', '19')
})

test('keyboard seeking and transport controls keep the selected throw and description in sync', async ({ page }) => {
  const { panel, slider } = await visit(page)
  const previous = panel.getByRole('button', { name: 'Previous throw' })
  const next = panel.getByRole('button', { name: 'Next throw' })
  await expect(next).toBeDisabled()
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuenow', '1')
  await expect(slider).toHaveAttribute('aria-valuetext', /Q1 12:56 · Complete · L\. Burden.*Right · -3 air yd.*\+0\.14 EPA/)
  await expect(previous).toBeDisabled()
  await slider.press('ArrowRight')
  await expect(panel.locator('.pass-spot').nth(1)).toHaveAttribute('data-active', 'true')
  await expect(panel.locator('.throw-details')).toContainText('Q1 09:40 · Incomplete')
  await slider.press('ArrowLeft')
  await expect(previous).toBeDisabled()
  await slider.press('End')
  await expect(slider).toHaveAttribute('aria-valuetext', /Q4 02:27 · Touchdown.*44 yd gain/)
  await previous.click()
  await expect(slider).toHaveAttribute('aria-valuenow', '33')
  await next.click()
  await expect(next).toBeDisabled()
})

test('playback restarts at the first throw, pauses, resumes and stops on the final throw', async ({ page }) => {
  const { panel, slider } = await visit(page)
  const play = panel.getByRole('button', { name: 'Play throws' })
  const pause = panel.getByRole('button', { name: 'Pause playback' })
  await expect(play).toBeVisible()
  await page.clock.pauseAt(new Date(now.getTime() + 60_000))
  await play.click()
  await expect(slider).toHaveAttribute('aria-valuenow', '1')
  await expect(panel.locator('.pass-spot[data-future=true]')).toHaveCount(33)
  await page.clock.fastForward(1500)
  await expect(slider).toHaveAttribute('aria-valuenow', '2')
  await pause.click()
  await page.clock.fastForward(5000)
  await expect(slider).toHaveAttribute('aria-valuenow', '2')
  await play.click()
  await page.clock.fastForward(1500)
  await expect(slider).toHaveAttribute('aria-valuenow', '3')
  await slider.press('End')
  await slider.press('ArrowLeft')
  await play.click()
  await page.clock.fastForward(1500)
  await expect(slider).toHaveAttribute('aria-valuenow', '34')
  await page.clock.fastForward(1500)
  await expect(play).toBeVisible()
  await expect(panel.locator('.pass-spot[data-future=true]')).toHaveCount(0)
})

test('320px layout keeps both charts and tracking visible with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { panel, tracking, slider } = await visit(page)
  await slider.scrollIntoViewIfNeeded()
  await page.evaluate(() => document.fonts.ready)
  await expect(slider.locator('.pass-glyph').first()).toHaveCSS('animation-name', 'none')
  await expect(tracking.locator('.qb-strip i').first()).toHaveCSS('animation-name', 'none')
  const first = await slider.locator('.pass-spot').first().boundingBox()
  await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2)
  await expect(slider).toHaveAttribute('aria-valuenow', '1')
  const fits = async locator => {
    const box = await locator.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  }
  await fits(slider)
  await fits(tracking)
  await panel.getByRole('button', { name: 'Zones' }).click()
  await fits(panel.locator('.zone-grid'))
  await expect(panel.locator('.zone-grid button').first()).toHaveCSS('animation-name', 'none')
})

test('no passing chart appears for a final without a matching game ID', async ({ page }) => {
  const { panel, tracking } = await visit(page, [{ ...season[0], id: 'unknown' }])
  await expect(panel).toHaveCount(0)
  await expect(tracking).toHaveCount(0)
})

test('selecting a weekly bar updates the passer, throw chart and all four tracking metrics', async ({ page }) => {
  const { panel, tracking, select } = await visit(page)
  const chart = tracking.getByRole('slider', { name: 'Time to throw by game' })
  await chart.press('Home')
  await expect(chart).toHaveAttribute('aria-valuenow', '1')
  await expect(chart).toHaveAttribute('aria-valuetext', /Week 1 · Caleb Williams/)
  await expect(panel.locator('.pass-spot')).toHaveCount(29)
  await expect(tracking.locator('.qb-strip [data-picked=true]')).toHaveCount(4)
  const last = tracking.locator('.qb-strip').last().locator('i').last()
  await last.click()
  await expect(select.locator('option:checked')).toHaveText('Wk 13 · JAX · Caleb Williams')
  await expect(panel.locator('.pass-spot')).toHaveCount(34)
  await expect(chart).toHaveAttribute('aria-valuetext', /Week 13 · Caleb Williams/)
})
