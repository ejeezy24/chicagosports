import { expect, test } from '@playwright/test'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { teamByKey } from '../../src/teams.js'

const games = snapshotFor(teamByKey('bears'), 2026).filter(game => game.week <= 13)

async function openDensity(page) {
  await page.clock.setFixedTime(new Date('2026-12-13T18:00:00Z'))
  await page.route('**/espn/**', route => route.fulfill({
    json: route.request().url().includes('/schedule?') ? { games } : { events: [] },
  }))
  await page.goto('/?team=bears&season=2026&tab=overview')
  const panel = page.locator('.pass-card')
  await panel.getByRole('button', { name: 'Density' }).click()
  return panel
}

test('density shows actual counts and follows arrow, hover and quarterback selection', async ({ page }) => {
  const panel = await openDensity(page)
  const cells = panel.locator('.density-grid button')
  if (await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))) {
    await expect(panel.locator('.density-gl')).toHaveAttribute('data-ready', 'true')
    await expect(panel.locator('.density-backdrop')).toBeHidden()
  }
  await expect(panel.locator('.density-grid b')).toHaveText(['0', '2', '4', '3', '2', '1', '4', '4', '5', '6', '0', '3'])
  await expect(panel.locator('.density-readout')).toContainText('17.6%')
  await cells.nth(9).press('ArrowRight')
  await expect(cells.nth(10)).toBeFocused()
  await expect(panel.locator('.density-readout')).toContainText('No throws in this zone')
  await cells.nth(10).press('ArrowUp')
  await expect(cells.nth(7)).toBeFocused()
  await cells.nth(7).press('Home')
  await expect(cells.first()).toBeFocused()
  await cells.nth(2).hover()
  await expect(panel.locator('.density-readout')).toContainText('3/4 complete · +2.86 EPA/throw')
  await panel.getByLabel('Passing game and quarterback').selectOption({ label: 'Wk 5 · GB · Case Keenum' })
  await expect(panel.locator('.density-key')).toContainText('19 of 19 charted')
  await expect(cells.nth(7)).toHaveAttribute('aria-pressed', 'true')
  await expect(panel.locator('.density-readout')).toContainText('6/8 complete · -0.20 EPA/throw')
  await panel.getByRole('button', { name: 'Throws', exact: true }).click()
  await expect(panel.locator('.pass-spot')).toHaveCount(19)
})

test.describe('mobile without WebGL', () => {
  test.use({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 320, height: 760 } })
  test('the SVG fallback supports touch, empty bins and reduced motion', async ({ page }) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === 'webgl2' ? null : get.call(this, kind, ...args)
      }
    })
    const panel = await openDensity(page)
    await expect(panel.locator('.density-backdrop')).toBeVisible()
    const left = panel.getByRole('button', { name: 'Left, 20+ air yards, 0 throws' })
    await left.tap()
    await expect(left).toHaveAttribute('aria-pressed', 'true')
    await expect(left.locator('b')).toHaveCSS('animation-name', 'none')
    await expect(panel.locator('.density-readout')).toContainText('0.0%')
    await panel.locator('.density-grid button').nth(2).tap()
    await expect(panel.locator('.density-readout')).toContainText('11.8%')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  })
})
