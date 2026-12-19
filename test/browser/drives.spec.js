import { test, expect } from '@playwright/test'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { teamByKey } from '../../src/teams.js'

const games = snapshotFor(teamByKey('bears'), 2025)

async function visit(page) {
  await page.route('**/espn/**', route => route.fulfill({ json: route.request().url().includes('/schedule?') ? { games } : { events: [] } }))
  await page.goto('/?team=bears&season=2025&tab=overview')
  const panel = page.locator('.impact-card')
  await panel.getByRole('button', { name: 'Drive replay' }).click()
  return panel
}

test('drive replay and probability share the exact selected snap on narrow screens without WebGL', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...args)
    }
  })
  const panel = await visit(page)
  const slider = panel.getByRole('slider', { name: 'Drive snap' })
  await expect(panel.locator('.drive-lane')).toHaveCount(12)
  await expect(panel.locator('.drive-summary')).toContainText('+88 yd')
  await slider.press('Home')
  await slider.press('ArrowDown')
  await expect(slider).toHaveAttribute('aria-valuenow', '2')
  await panel.locator('.drive-link').click()
  await expect(panel.locator('.impact-description')).toContainText('C. Loveland')
  await panel.getByRole('button', { name: 'View drive #14' }).click()
  await expect(slider).toHaveAttribute('aria-valuenow', '2')
  await panel.getByRole('button', { name: 'DET', exact: true }).click()
  await expect(panel.locator('.drive-pitch > b').first()).toHaveText('DET')
  await panel.locator('.drive-lane').first().click()
  await expect(slider).toHaveAttribute('aria-valuenow', '1')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('replay advances, pauses and releases its timer on a game change', async ({ page }) => {
  await page.clock.install()
  const panel = await visit(page)
  const slider = panel.getByRole('slider', { name: 'Drive snap' })
  await panel.getByRole('button', { name: 'Replay', exact: true }).click()
  await expect(slider).toHaveAttribute('aria-valuenow', '1')
  await page.clock.fastForward(1700)
  await expect(slider).toHaveAttribute('aria-valuenow', '2')
  await panel.getByRole('button', { name: 'Pause', exact: true }).click()
  await page.clock.fastForward(3000)
  await expect(slider).toHaveAttribute('aria-valuenow', '2')
  await panel.getByRole('button', { name: 'Play', exact: true }).click()
  await panel.getByLabel('Win probability game').selectOption('1')
  await page.clock.fastForward(2500)
  await expect(panel.locator('.impact-plot')).toBeVisible()
  await expect(panel.locator('.impact-values')).toContainText('MIN')
})
