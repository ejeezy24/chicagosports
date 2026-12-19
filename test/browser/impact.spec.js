import { test, expect } from '@playwright/test'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { teamByKey } from '../../src/teams.js'

const games = snapshotFor(teamByKey('bears'), 2025)

test('Bears probability playback, situational stats and keyboard controls work without WebGL', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 })
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : original.call(this, type, ...args)
    }
  })
  await page.route('**/espn/**', route => route.fulfill({ json: route.request().url().includes('/schedule?') ? { games } : { events: [] } }))
  await page.goto('/?team=bears&season=2025&tab=overview')
  const panel = page.locator('.impact-card')
  const slider = panel.getByRole('slider')
  await expect(panel.locator('svg polyline')).toBeVisible()
  await expect(panel.getByLabel('Win probability game').locator('option')).toHaveCount(17)
  await slider.press('End')
  await expect(panel.locator('.impact-description')).toContainText('42-yard field goal')
  await expect(panel.locator('.impact-readout strong')).toHaveText('0.0%')
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuenow', '1')
  await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuenow', '2')
  await panel.getByLabel('Win probability game').selectOption('1')
  await expect(panel.locator('.impact-values')).toContainText('MIN')
  const all = await panel.locator('.impact-values').innerText()
  await panel.getByLabel('Down or field position').selectOption('Red zone')
  await expect(panel.locator('.impact-values')).not.toHaveText(all)
  await expect(panel).not.toContainText(/NaN|Infinity/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('next-up link opens shared pregame preview where prices keep opening and current markets separate', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2025-09-07T20:00:00Z'))
  const game = { ...games[0], completed: false, state: 'pre', detail: 'Scheduled', result: null, ourScore: null, theirScore: null }
  const summary = {
    header: { id: game.id, competitions: [{ status: { type: { state: 'pre' } } }] },
    pickcenter: [{
      provider: { name: 'Test book' },
      moneyline: { away: { open: { odds: '-140' }, close: { odds: '-125' } }, home: { open: { odds: '+120' }, close: { odds: '+105' } } },
    }],
  }
  await page.route('**/espn/**', route => {
    const url = route.request().url()
    return route.fulfill({ json: url.includes('/schedule?') ? { games: [game] } : url.includes('/summary?') ? summary : { events: [] } })
  })
  await page.goto('/?team=bears&season=2025&tab=overview')
  await page.getByRole('button', { name: /Game preview & odds/i }).click()
  await expect(page).toHaveURL(new RegExp(`tab=schedule&game=${game.id}`))
  await page.locator('.odds-disclosure > summary').click()
  const panel = page.locator('.odds-panel')
  await expect(panel).toContainText('Test book via ESPN')
  await expect(panel.getByRole('table')).toContainText('+105')
  await panel.getByRole('button', { name: 'Opening' }).click()
  await expect(panel.getByRole('table')).toContainText('+120')
  await expect(panel.getByRole('table')).not.toContainText('+105')
})
