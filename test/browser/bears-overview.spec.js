import { expect, test } from '@playwright/test'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { teamByKey } from '../../src/teams.js'

const season = snapshotFor(teamByKey('bears'), 2025)

async function visit(page, games = season) {
  await page.clock.setFixedTime(new Date('2026-12-13T18:00:00Z'))
  await page.route('**/espn/**', route => route.fulfill({
    json: route.request().url().includes('/schedule?') ? { games } : { events: [] },
  }))
  await page.route('**/i/teamlogos/**', route => route.abort())
  await page.goto('/?team=bears&season=2025&tab=overview')
}

test('weekly chart filters rivals, retains week labels and opens games by keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 850 })
  await visit(page)
  const panel = page.locator('.bears-schedule')
  const weeks = panel.locator('.bears-week')
  await expect(weeks).toHaveCount(17)
  await expect(panel.locator('.bears-key')).toContainText('7–4 in one-score games')
  await panel.getByRole('button', { name: 'Previous Bears result' }).click()
  await expect(panel.locator('.bears-scoreline')).toContainText('Wk 17')
  await panel.getByRole('button', { name: 'Next Bears result' }).click()
  await expect(panel.locator('.bears-scoreline')).toContainText('Wk 18')
  await panel.getByRole('button', { name: 'NFC North' }).click()
  await expect(weeks).toHaveCount(6)
  await expect(panel.locator('.bears-key')).toContainText('2–4 vs NFC North')
  await expect(panel.locator('.bears-key')).toContainText('2–3 in one-score games')
  await expect(weeks.locator('.club-logo > span')).toHaveText(['MIN', 'DET', 'MIN', 'GB', 'GB', 'DET'])
  await weeks.first().press('End')
  await weeks.last().press('ArrowLeft')
  await expect(weeks.nth(4)).toBeFocused()
  await expect(weeks.nth(4)).toContainText('Wk 16')
  await expect(panel.locator('.bears-scoreline')).toContainText('Bears 22–16 Packers')
  await expect(panel.locator('.bears-scoreline')).toContainText('+6 pts')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await weeks.nth(4).press('Enter')
  await expect(page).toHaveURL(/team=bears&season=2025&tab=schedule&game=401772613/)
})

test('efficiency switches between season and weekly attempts, scores and overtime', async ({ page }) => {
  await visit(page)
  const panel = page.locator('.bears-efficiency')
  const periods = panel.locator('.bears-periods')
  await expect(panel).toContainText('17 of 17 games')
  await expect(periods.locator('strong')).toHaveText(['102–61', '93–143', '92–87', '148–124', '6–0'])
  await panel.getByRole('combobox', { name: 'Efficiency sample' }).selectOption('401772810')
  await expect(periods.locator('strong')).toHaveText(['7–0', '3–6', '7–0', '7–21'])
  const rows = panel.locator('.bears-comparison-row')
  await expect(rows.first()).toContainText('5.03')
  await expect(rows.nth(2)).toContainText('No attempts')
  await expect(rows.nth(3)).toContainText('100.0%')
  await expect(panel).not.toContainText(/NaN|Infinity/)
})

test('missing box scores leave weekly results intact without inventing efficiency', async ({ page }) => {
  const game = { ...season[2], id: 'unknown' }
  await visit(page, [game])
  const panel = page.locator('.bears-schedule')
  await expect(panel.locator('.bears-week')).toHaveCount(1)
  await expect(page.locator('.bears-efficiency')).toHaveCount(0)
  await panel.getByRole('button', { name: 'NFC North' }).click()
  await expect(panel).toContainText('No completed games against NFC North')
  await panel.getByRole('button', { name: 'All games' }).click()
  await expect(panel.locator('.bears-week')).toHaveCount(1)
})

test('the tracer visits the game markers once per range and respects motion preferences', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 325 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    window.traces = []
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      if (this.matches('.plot-dot.actual')) window.traces.push(frames)
      return animate.call(this, frames, options)
    }
  })
  await visit(page)
  const plot = page.locator('.analytics-plot').first()
  const points = plot.locator('.trend-point')
  const range = page.getByRole('combobox', { name: 'Performance range' })
  const traces = () => page.evaluate(() => window.traces.map(path => path.length))
  await expect(points).toHaveCount(17)
  expect(await traces()).toEqual([])
  await plot.scrollIntoViewIfNeeded()
  await expect.poll(traces).toEqual([17])
  const positions = await points.evaluateAll(nodes => nodes.map(({ style }) => [parseFloat(style.left), parseFloat(style.top)]))
  const frames = await page.evaluate(() => window.traces[0].map(frame => [parseFloat(frame.left), parseFloat(frame.top)]))
  positions.forEach(([left, top], index) => {
    expect(frames[index][0]).toBeCloseTo(left, 2)
    expect(frames[index][1]).toBeCloseTo(top, 2)
  })
  await plot.hover()
  await expect(plot.locator('.plot-tip')).toBeVisible()
  await page.mouse.move(0, 0)
  await range.selectOption('5')
  await plot.scrollIntoViewIfNeeded()
  await expect.poll(traces).toEqual([17, 5])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await range.selectOption('10')
  await expect(points).toHaveCount(10)
  await expect(plot.locator('.trend-layer')).toBeVisible()
  expect(await traces()).toEqual([17, 5])
})
