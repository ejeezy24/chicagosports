import { expect, test } from '@playwright/test'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { teamByKey } from '../../src/teams.js'

const games = snapshotFor(teamByKey('bears'), 2025)

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/espn/**', route => route.fulfill({
    json: route.request().url().includes('/schedule?') ? { games } : { events: [] },
  }))
  await page.route('**/i/teamlogos/**', route => route.abort())
})

test('quarter margins sync with the efficiency menu and leave unplayed overtime blank', async ({ page }) => {
  await page.goto('/?team=bears&season=2025&tab=overview')
  const chart = page.locator('.quarter-matrix')
  const readout = chart.locator('.quarter-inspect')
  const menu = page.getByRole('combobox', { name: 'Efficiency sample' })
  await expect(chart.locator('.quarter-cell')).toHaveCount(17 * 4 + 1)
  await chart.getByRole('button', { name: /Week 16 OT/ }).click()
  await expect(menu).toHaveValue('401772613')
  await expect(readout).toContainText('Bears 6–0 Packers')
  await expect(page.locator('.bears-periods strong').last()).toHaveText('6–0')
  await menu.selectOption('401772810')
  await expect(readout).toContainText('Week 1 · Q4')
  await expect(readout).toContainText('Bears 7–21 Vikings')
  await menu.selectOption('401772613')
  await expect(readout).toContainText('Week 16 · Q4')
  await page.setViewportSize({ width: 320, height: 740 })
  const current = chart.locator('.quarter-cell[tabindex="0"]')
  await expect(current).toHaveAccessibleName(/Week 16 Q4/)
  await expect.poll(() => current.evaluate(cell => {
    const bounds = cell.closest('.quarter-scroll').getBoundingClientRect()
    const box = cell.getBoundingClientRect()
    return box.left >= bounds.left && box.right <= bounds.right
  })).toBe(true)
  await chart.getByRole('button', { name: 'Show season totals' }).click()
  await expect(menu).toHaveValue('')
  await expect(chart.locator('.quarter-cell[data-marked=true]')).toHaveCount(0)
  await page.getByRole('checkbox', { name: /Spoiler-free/ }).check()
  await expect(chart).toHaveCount(0)
})

test('the 320px chart retains all three colors, keyboard and step controls without WebGL', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...args)
    }
  })
  await page.goto('/?team=bears&season=2025&tab=overview')
  const chart = page.locator('.quarter-matrix')
  const details = chart.locator('.quarter-inspect')
  await chart.scrollIntoViewIfNeeded()
  const colors = await chart.evaluate(el => ['chi', 'even', 'opp'].map(side =>
    getComputedStyle(el.querySelector(`[data-side="${side}"]`)).backgroundColor))
  expect(new Set(colors).size).toBe(3)
  expect(colors).not.toContain('rgba(0, 0, 0, 0)')
  const first = chart.locator('.quarter-cell').first()
  await first.focus()
  await first.press('ArrowDown')
  await expect(details).toContainText('Week 1 · Q2')
  await page.keyboard.press('ArrowRight')
  await expect(details).toContainText('Bears 7–14 Lions')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('combobox', { name: 'Efficiency sample' })).toHaveValue('401772835')
  await chart.getByRole('button', { name: 'Next game in quarter chart' }).click()
  await expect(details).toContainText('Week 3 · Q2')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
