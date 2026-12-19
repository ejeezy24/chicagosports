import { expect, test } from '@playwright/test'
import { TEAMS } from '../../src/teams.js'
import { leagueClubs } from '../../src/leagueClubs.js'
import { comparisonFinals } from '../../src/teamComparison.js'

const finals = (id, season, length = 6) => Array.from({ length }, (_, i) => ({
  id: id + '-' + i, season, seasonType: 2, usId: id, home: true,
  opponent: { id: '999', name: 'Other club' }, date: `${season}-10-0${i + 1}T19:00:00Z`,
  completed: true, state: 'post', ourScore: Number(id) + i, theirScore: 2, result: 'W',
}))

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/i/teamlogos/**', route => route.abort())
  await page.route('**/espn/**', route => {
    const url = new URL(route.request().url())
    const id = url.pathname.match(/teams\/(\d+)\/schedule$/)?.[1]
    const season = Number(url.searchParams.get('season'))
    return route.fulfill({ json: id ? { games: finals(id, season, id === '9' ? 4 : 6) } : { events: [] } })
  })
  await page.route('**/espncore/**', route => route.fulfill({ json: {} }))
})

test('comparison changes both teams, swaps records and keeps the available sample size visible', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 830 })
  await page.goto('/?team=bears&tab=stats&season=2025')
  const panel = page.getByRole('region', { name: 'Compare teams' })
  const first = panel.getByRole('combobox', { name: 'Team A' })
  const second = panel.getByRole('combobox', { name: 'Team B' })
  const records = panel.locator('.club-compare-record')
  const scored = panel.locator('.club-compare-row').filter({ hasText: 'Points scored' }).locator('b')
  const margin = panel.getByRole('slider', { name: 'Minimum final margin' })
  await margin.press('ArrowRight')
  await expect(panel.locator('.margin-readings span')).toHaveText(['5 of 6 games', '4 of 4 games'])
  await expect(first).toHaveValue('bears')
  await expect(second).toHaveValue('nfl-9')
  await expect(records).toHaveText(['6–0 6 games', '4–0 4 games'])
  await expect(scored).toHaveText(['Chicago Bears 5.50', 'Green Bay Packers 10.50'])
  await panel.getByRole('button', { name: 'Totals' }).click()
  await expect(scored).toHaveText(['Chicago Bears 33', 'Green Bay Packers 42'])
  await panel.getByLabel('Comparison range').selectOption('5')
  await expect(scored).toHaveText(['Chicago Bears 30', 'Green Bay Packers 42'])
  await panel.getByRole('button', { name: 'Swap teams' }).press('Enter')
  await expect(first).toHaveValue('nfl-9')
  await expect(panel.locator('.margin-readings span')).toHaveText(['4 of 4 games', '5 of 5 games'])
  await expect(scored).toHaveText(['Green Bay Packers 42', 'Chicago Bears 30'])
  await second.selectOption({ label: 'Detroit Lions' })
  await first.selectOption({ label: 'Minnesota Vikings' })
  await expect(scored).toHaveText(['Minnesota Vikings 95', 'Detroit Lions 55'])
  await second.selectOption({ label: 'Minnesota Vikings' })
  await expect(scored).toHaveText(['Detroit Lions 55', 'Minnesota Vikings 95'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByRole('checkbox', { name: /Spoiler-free/ }).check()
  await expect(panel).toHaveCount(0)
})

test('all five clubs have league-specific pickers, scoring units and correct season labels', async ({ page }) => {
  for (const team of TEAMS) {
    const clubs = leagueClubs(team)
    await page.goto('/?team=' + team.key + '&tab=stats&season=2025')
    const panel = page.locator('.club-compare')
    await expect(panel.getByLabel('Team A').locator('option')).toHaveCount(clubs.length)
    await expect(panel.getByLabel('Team B').locator('option')).toHaveCount(clubs.length)
    await expect(panel.getByLabel('Team A')).toHaveValue(team.key)
    await expect(panel.getByLabel('Comparison category')).toHaveValue('Results')
    expect(await panel.getByLabel('Comparison category').locator('option').count()).toBeGreaterThan(1)
    await expect(panel.locator('.club-compare-title')).toContainText(team.seasonStyle === 'split' ? '2024-25' : '2025')
    const units = team.league === 'mlb' ? 'Runs' : team.league === 'nhl' ? 'Goals' : 'Points'
    await expect(panel.locator('.club-compare-chart')).toContainText(units + ' scored')
  }
})

function passingFeed(id) {
  const games = id === '9' ? 4 : 6
  const yards = games * (Number(id) + 200)
  const group = (displayName, values) => ({
    name: displayName.toLowerCase(), displayName,
    stats: Object.entries(values).map(([name, value]) => ({
      name, displayName: name, value, displayValue: value.toLocaleString('en-US'),
    })),
  })
  return {
    team: { id }, season: { year: 2025 },
    splits: { categories: [
      group('General', { gamesPlayed: games }),
      group('Passing', { passingYards: yards, netPassingYards: yards, passingTouchdowns: games * 2,
        completions: games * 20, passingAttempts: games * 30, completionPct: 66.7, interceptions: 2 }),
    ] },
  }
}

test('passing uses each team’s full ESPN sample and restores the recent results range', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 830 })
  await page.route('**/espncore/**', route => {
    const id = route.request().url().match(/teams\/(\d+)\/statistics/)[1]
    return route.fulfill({ json: passingFeed(id) })
  })
  await page.goto('/?team=bears&tab=stats&season=2025')
  const panel = page.locator('.club-compare')
  const category = panel.getByLabel('Comparison category')
  const range = panel.getByLabel('Comparison range')
  const records = panel.locator('.club-compare-record')
  await range.selectOption('5')
  await expect(records.first()).toContainText('5 games')
  await category.selectOption('Passing')
  await expect(range).toBeDisabled()
  await expect(records.first()).toContainText('6 games')
  const bars = panel.locator('.club-compare-chart')
  await expect(bars).toContainText('Chicago Bears 203')
  await expect(bars).toContainText('Green Bay Packers 209')
  await panel.getByRole('button', { name: 'Totals' }).click()
  await expect(bars).toContainText(/Chicago Bears 1,?218/)
  await expect(bars).toContainText('Green Bay Packers 836')
  await panel.getByRole('button', { name: 'Swap teams' }).press('Enter')
  await expect(bars.locator('b').first()).toContainText('Green Bay Packers')
  await panel.getByLabel('Team B').selectOption({ label: 'Detroit Lions' })
  await expect(bars).toContainText(/Detroit Lions 1,?248/)
  await expect(bars).not.toContainText('Chicago Bears')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await category.selectOption('Results')
  await expect(range).toHaveValue('5')
  await expect(records.last()).toContainText('5 games')
})

test('category errors can be retried and an unrelated team feed cannot populate the chart', async ({ page }) => {
  let offline = true
  await page.route('**/v2/sports/football/leagues/nfl/seasons/**', route => {
    const id = route.request().url().match(/teams\/(\d+)\/statistics/)[1]
    if (id === '9' && offline) return route.fulfill({ status: 404, json: {} })
    return route.fulfill({ json: passingFeed(id === '8' ? '9' : id) })
  })
  await page.goto('/?team=bears&tab=stats&season=2025')
  const panel = page.locator('.club-compare')
  await panel.getByLabel('Comparison category').selectOption('Passing')
  const retry = panel.getByRole('button', { name: 'Retry team stats' })
  await expect(retry).toBeVisible()
  offline = false
  await retry.click()
  await expect(panel.locator('.club-compare-chart')).toContainText('Green Bay Packers 209')
  await panel.getByLabel('Team B').selectOption({ label: 'Detroit Lions' })
  await expect(panel).toContainText('No matching')
  await expect(panel.locator('.club-compare-chart')).toHaveCount(0)
})

test('invalid finals, duplicate games, unrelated teams and partial schedules cannot pad a comparison', () => {
  const bears = TEAMS.find(team => team.key === 'bears')
  const cubs = TEAMS.find(team => team.key === 'cubs')
  const [game] = finals('3', 2025)
  const games = [game, game, { ...game, id: 'x', season: 2024 }, { ...game, id: 'y', theirScore: null },
    { ...game, id: 'z', usId: '15' }, { ...game, id: 'p', seasonType: 3 }]
  expect(comparisonFinals(bears, 2025, { games })).toEqual([game])
  expect(comparisonFinals(bears, 2025, { season: { year: 2026 }, games })).toEqual([])
  expect(comparisonFinals(cubs, 1989, { games: finals('16', 1989) })).toEqual([])
  const packers = leagueClubs(bears).find(team => team.abbr === 'GB')
  const archive = { ...game, id: '538-1985', usId: 'GB', season: undefined }
  expect(comparisonFinals(packers, 1985, { season: 1985, team: 'GB', games: [archive] })).toEqual([archive])
  expect(comparisonFinals(bears, 1985, { season: 1985, team: 'GB', games: [archive] })).toEqual([])
})
