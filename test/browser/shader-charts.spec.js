import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const weekly = JSON.parse(readFileSync(new URL('../../public/data/players/bears-2026.json', import.meta.url)))
const caleb = weekly.players.find(p => p.player_display_name === 'Caleb Williams')
const log = caleb.log
const count = log.length
const midIdx = Math.round(0.5 * (count - 1))
const mid = log[midIdx]
const midNext = log[midIdx + 1]
const midPrev = log[midIdx - 1]
const last = log.at(-1)
const last5 = log.slice(-5)
const reading = (g, key, unit) => `Week ${g.week} · ${g.opponent} · ${g.stats[key].toLocaleString('en-US', { maximumFractionDigits: 2 })} ${unit}`
const playerPage = '/?team=bears&tab=players&season=2026'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T17:00:00Z'))
  await page.route('**/espn/**', route => route.fulfill({ json: { team: {}, events: [] } }))
  await page.route('**/api/nfl-player-stats**', route => route.fulfill({ json: weekly }))
  await page.route('https://static.www.nfl.com/**', route => route.abort())
})

async function openLog(page) {
  await page.goto(playerPage)
  const plot = page.locator('.pi-game-plot')
  await expect(plot).toHaveRole('slider')
  await expect(plot).toHaveAccessibleName('Yards by game')
  await expect(plot).toHaveAttribute('aria-valuemax', String(count))
  await plot.scrollIntoViewIfNeeded()
  return plot
}

async function expectReading(page, plot, index, text) {
  await expect(plot).toHaveAttribute('aria-valuenow', String(index))
  await expect(plot).toHaveAttribute('aria-valuetext', text)
  await expect(page.locator('.pi-chart-read b')).toHaveText(text)
}

async function expectLine(plot) {
  await expect(plot.locator('canvas[data-ready="true"]')).not.toBeVisible()
  const line = plot.locator('svg polyline')
  await expect(line).toBeVisible()
  await expect(line).toHaveCSS('opacity', '1')
  await expect.poll(() => line.evaluate(node => node.points.numberOfItems)).toBe(count)
}

test('default shader follows pointer and keyboard, replots EPA and switches to line view and back', async ({ page }) => {
  const plot = await openLog(page)
  // Probe the browser separately so a broken application shader fails the test.
  const supported = await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))
  test.skip(!supported, 'This browser has no WebGL2 context')

  const buttons = page.locator('.pi')
  const shader = buttons.getByRole('button', { name: 'Shader view', exact: true })
  const line = buttons.getByRole('button', { name: 'Line view', exact: true })
  const canvas = plot.locator('canvas[data-ready="true"]')
  await expect(shader).toHaveAttribute('aria-pressed', 'true')
  await expect(canvas).toBeVisible()
  const box = await plot.boundingBox()
  await plot.hover({ position: { x: box.width * midIdx / (count - 1), y: box.height / 2 } })
  await expectReading(page, plot, midIdx + 1, reading(mid, 'passing_yards', 'yards'))
  await plot.press('ArrowRight')
  await expectReading(page, plot, midIdx + 2, reading(midNext, 'passing_yards', 'yards'))

  await page.getByLabel('Game log metric').selectOption('EPA')
  await expect(plot).toHaveAccessibleName('Expected points added by game')
  await expect(canvas).toBeVisible()
  await plot.press('Home')
  await plot.press('ArrowRight')
  await expectReading(page, plot, 2, 'Week 2 · MIN · -0.27 EPA')

  await line.click()
  await expect(line).toHaveAttribute('aria-pressed', 'true')
  await expectLine(plot)
  await plot.press('End')
  await expectReading(page, plot, count, reading(last, 'passing_epa', 'EPA'))
  await shader.click()
  await expect(shader).toHaveAttribute('aria-pressed', 'true')
  await expect(canvas).toBeVisible()
  await plot.press('Home')
  await expectReading(page, plot, 1, 'Week 1 · CAR · 14.64 EPA')
})

test('reduced motion keeps the mobile game log still and keyboard accessible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 800 })
  const plot = await openLog(page)
  await expect(plot).toHaveAttribute('data-entered', 'static')
  await expect(plot.locator('.pi-trace')).toHaveCSS('animation-name', 'none')
  await page.getByLabel('Game log range').selectOption('5')
  await expect(plot).toHaveAttribute('aria-valuemax', '5')
  await plot.press('Home')
  await expectReading(page, plot, 1, reading(last5[0], 'passing_yards', 'yards'))
  await plot.press('ArrowUp')
  await expectReading(page, plot, 2, reading(last5[1], 'passing_yards', 'yards'))
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('without WebGL2 the SVG line, labels and selected game still respond to input', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl2') return null
      return getContext.call(this, type, ...args)
    }
  })
  const plot = await openLog(page)
  await expectLine(plot)
  await expect(plot.locator('.pi-tick-x').first()).toHaveText('W' + log[0].week)
  await expect(plot.locator('.pi-tick-x').last()).toHaveText('W' + last.week)
  const box = await plot.boundingBox()
  await plot.click({ position: { x: box.width * midIdx / (count - 1), y: box.height / 2 } })
  await expectReading(page, plot, midIdx + 1, reading(mid, 'passing_yards', 'yards'))
  await plot.press('ArrowLeft')
  await expectReading(page, plot, midIdx, reading(midPrev, 'passing_yards', 'yards'))
  await page.getByLabel('Game log metric').selectOption('EPA')
  await expectLine(plot)
  await plot.press('Home')
  await expectReading(page, plot, 1, 'Week 1 · CAR · 14.64 EPA')
})

test('shader animation pauses for reduced motion and recovers after WebGL context loss', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    if (!window.WebGL2RenderingContext) return
    const draw = WebGL2RenderingContext.prototype.drawArrays
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      this.canvas.framesDrawn = (this.canvas.framesDrawn ?? 0) + 1
      return draw.apply(this, args)
    }
  })
  const plot = await openLog(page)
  const canvas = plot.locator('canvas')
  const supported = await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))
  test.skip(!supported, 'This browser has no WebGL2 context')
  const frames = () => canvas.evaluate(node => node.framesDrawn)
  await expect.poll(frames).toBeGreaterThan(2)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await plot.press('Home')
  await expectReading(page, plot, 1, 'Week 1 · CAR · 269 yards')
  // Wait for the last input-triggered repaint, then verify full frames stop.
  const settle = () => page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  }))
  await settle()
  const still = await frames()
  await settle()
  expect(await frames()).toBe(still)
  const canLose = await canvas.evaluate(node => {
    const extension = node.getContext('webgl2').getExtension('WEBGL_lose_context')
    node.contextControl = extension
    extension?.loseContext()
    return !!extension
  })
  if (canLose) {
    await expectLine(plot)
    await plot.press('ArrowRight')
    await canvas.evaluate(node => node.contextControl.restoreContext())
    await expect(canvas).toHaveAttribute('data-ready', 'true')
    await expect(plot).toHaveAttribute('aria-valuenow', '2')
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(frames).toBeGreaterThan(still + 3)
})
