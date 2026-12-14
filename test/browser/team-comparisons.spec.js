import { expect, test } from '@playwright/test'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { teamByKey } from '../../src/teams.js'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T18:00:00Z'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/espn/**', route => {
    const url = new URL(route.request().url())
    const json = url.pathname.endsWith('/schedule')
      ? { games: snapshotFor(teamByKey('bears'), url.searchParams.get('season')) } : { events: [] }
    return route.fulfill({ json })
  })
  await page.route('**/api/nfl-player-stats**', route => route.fulfill({ json: { players: [] } }))
})

test('team trends use attempt-weighted rates, with keyboard game selection and box score details', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 })
  await page.goto('/?team=bears&season=2025&tab=stats')
  await page.getByLabel('Trend statistic').selectOption('thirdDown')
  await page.getByLabel('Trend window').selectOption('0')
  await expect(page.locator('.compare-legend')).toContainText('42.7%')
  const slider = page.locator('.compare-scrub input')
  await slider.press('ArrowLeft')
  await expect(slider).toHaveValue('16')
  await page.getByRole('button', { name: 'Record splits' }).click()
  await expect(page.locator('.breakdown-rows')).toContainText('Margin ≤ 8')
  await page.getByRole('button', { name: 'Advanced stats' }).click()
  await expect(page.locator('.stat-groups')).toContainText('Red zone TD rate')
  await expect(page.locator('.stat-groups')).toContainText('58.2%')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('showdown totals follow the selected game and swap both seasons', async ({ page }) => {
  await page.goto('/?team=bears&season=2026&tab=showdown')
  await page.getByLabel('Showdown statistic').selectOption('margin')
  const slider = page.locator('.comparison-slider input')
  await slider.press('Home')
  await expect(slider).toHaveValue('1')
  const oneGame = snapshotFor(teamByKey('bears'), 2026)[0]
  const row = page.locator('.comparison-table tbody tr').filter({ hasText: 'Differential' })
  await expect(row.locator('td').first()).toContainText(String(oneGame.ourScore - oneGame.theirScore))
  await page.getByRole('button', { name: 'Swap seasons' }).click()
  await expect(page.getByLabel('Season A', { exact: true })).toHaveValue('2025')
  await expect(page.getByLabel('Season B', { exact: true })).toHaveValue('2026')
})

test('NFC North rivalries toggle totals and jump to the selected matchup', async ({ page }) => {
  await page.goto('/?team=bears&season=2025&tab=rivalry')
  await page.getByRole('button', { name: 'GB', exact: true }).click()
  await page.getByRole('button', { name: 'Series totals' }).click()
  await expect(page.locator('.series-rows b')).toHaveText(['43', '44'])
  await page.getByRole('button', { name: 'Per game' }).click()
  await page.getByRole('button', { name: /Find game/ }).first().click()
  await expect(page.locator('[id^=rival-game-]').first()).toBeFocused()
  await page.getByRole('button', { name: 'MIN', exact: true }).click()
  await expect(page.locator('.series-hero')).toContainText('Vikings')
})

test('archive story filters venue results and keeps saved seasons through navigation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 })
  await page.goto('/?team=bears&season=2025&tab=archive')
  await expect(page.locator('.form-key')).toContainText('11-6 through game 17')
  await page.getByLabel('Season results venue').selectOption('Home')
  await expect(page.locator('.form-key')).toContainText('6-2 through game 8')
  await page.getByLabel('Explore season results').press('ArrowLeft')
  await expect(page.locator('.form-key')).toContainText('through game 7')
  await page.locator('.share-actions .favorite-button').click()
  await page.locator('.archive-nav').getByRole('button', { name: 'Favorites' }).click()
  await expect(page.locator('.search-result')).toContainText('2025 Bears')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
