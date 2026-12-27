import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const weekly = JSON.parse(readFileSync(new URL('../../public/data/players/bears-2026.json', import.meta.url)))
const caleb = weekly.players.find(p => p.player_display_name === 'Caleb Williams')
const calebLast = caleb.log.at(-1)
const calebLast5Start = caleb.log.slice(-5)[0]
const calebLastEpa = calebLast.stats.passing_epa.toLocaleString('en-US', { maximumFractionDigits: 2 })
const calebYards = String(caleb.passing_yards)
const calebYdsPerGame = (caleb.passing_yards / caleb.games).toFixed(2)
const calebCmpPct = (100 * caleb.completions / caleb.attempts).toFixed(1) + '%'
const playerPage = '/?team=bears&tab=players&season=2026'

// Deliberately shorter synthetic log with a gap between appearances, distinct
// IDs and a different reporting cutoff from the saved Bears fixture.
const packers = {
  team: 'GB', season: 2026, through: 4,
  players: [
    {
      player_id: 'gb-1', player_display_name: 'Taylor Green', position: 'QB',
      games: 2, attempts: 54, completions: 37, passing_yards: 510, passing_tds: 3, passing_interceptions: 1,
    },
    {
      player_id: 'gb-2', player_display_name: 'Alex Bay', position: 'QB',
      games: 2, attempts: 39, completions: 28, passing_yards: 371, passing_tds: 2, passing_interceptions: 0,
      log: [
        { week: 1, opponent: 'DET', stats: { passing_yards: 160, passing_tds: 0, passing_epa: -3.5 } },
        { week: 4, opponent: 'MIN', stats: { passing_yards: 211, passing_tds: 2, passing_epa: 5.25 } },
      ],
    },
  ],
}

async function visit(page, available = () => true) {
  await page.clock.setFixedTime(new Date('2026-12-13T17:00:00Z'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/espn/**', route => route.fulfill({ json: { team: {}, events: [] } }))
  await page.route('https://static.www.nfl.com/**', route => route.abort())
  await page.route('**/i/teamlogos/**', route => route.abort())
  await page.route('**/api/nfl-player-stats**', route => {
    const team = new URL(route.request().url()).searchParams.get('team')
    if (team === 'CHI') return route.fulfill({ json: weekly })
    if (team === 'GB' && available()) return route.fulfill({ json: packers })
    return route.fulfill({ status: 404, json: {} })
  })
  await page.goto(playerPage)
  return page.getByRole('region', { name: 'Player comparison' })
}

async function chooseRival(panel) {
  await panel.getByLabel('Player B team').selectOption('nfl-9')
  const rival = panel.getByLabel('Compare with')
  await expect(rival.locator('option')).toHaveText(['Taylor Green', 'Alex Bay'])
  await rival.selectOption({ label: 'Alex Bay' })
  await expect(panel.locator('.pi-versus b')).toHaveText(['Caleb Williams', 'Alex Bay'])
}

test('selecting a rival and swapping players keeps each team, stat and cutoff with its player', async ({ page }) => {
  const panel = await visit(page)
  await expect(panel.getByLabel('Player B team').locator('option')).toHaveCount(32)
  await chooseRival(panel)
  const yards = panel.locator('.pi-versus > div').filter({ hasText: 'YDS' }).locator('strong')
  await expect(yards).toHaveText([calebYards, '371'])
  await expect(panel.locator('.duel-cutoffs')).toHaveText(`CHI through Week ${weekly.through} · GB through Week 4`)
  await expect(panel.locator('.pi-shape')).toHaveCount(2)

  await panel.getByRole('button', { name: 'Swap players' }).press('Enter')
  await expect(panel.getByLabel('Player A team')).toHaveValue('nfl-9')
  await expect(panel.getByLabel('Player B team')).toHaveValue('bears')
  await expect(panel.getByLabel('Player A', { exact: true })).toHaveValue('gb-2')
  await expect(panel.locator('.pi-versus b')).toHaveText(['Alex Bay', 'Caleb Williams'])
  await expect(yards).toHaveText(['371', calebYards])
  await expect(panel.locator('.duel-cutoffs')).toHaveText(`GB through Week 4 · CHI through Week ${weekly.through}`)
  await panel.getByRole('button', { name: /All \d+ stats/ }).click()
  await expect(panel.getByRole('button', { name: 'Key stats' })).toHaveAttribute('aria-expanded', 'true')
  await expect(page).toHaveURL(/team=bears/)
})

test('mobile comparison aligns appearances, changes metric and shows gaps after the shorter log', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  const panel = await visit(page)
  await chooseRival(panel)
  await panel.getByRole('button', { name: 'By game' }).click()
  const slider = panel.getByRole('slider')
  await expect(slider).toHaveAttribute('max', String(caleb.log.length))
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Game 1, Caleb Williams 269, Alex Bay 160')
  await panel.getByLabel('Player comparison metric').selectOption('EPA')
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Game 1, Caleb Williams 14.64, Alex Bay -3.5')
  await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Game 2, Caleb Williams -0.27, Alex Bay 5.25')
  await expect(panel.locator('.compare-scrub label span')).toHaveText(['Week 2 · MIN', 'Week 4 · MIN'])
  await slider.press('End')
  await expect(slider).toHaveAttribute('aria-valuetext', `Game ${caleb.log.length}, Caleb Williams ${calebLastEpa}, Alex Bay —`)
  await expect(panel.locator('.compare-scrub')).toContainText('No appearance')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await panel.getByRole('button', { name: 'Season', exact: true }).click()
  await expect(panel.locator('.pi-versus b')).toHaveText(['Caleb Williams', 'Alex Bay'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('failed rival feeds never substitute Bears data and can be retried in place', async ({ page }) => {
  let available = false
  const panel = await visit(page, () => available)
  await panel.getByLabel('Player B team').selectOption('nfl-9')
  await expect(panel.getByRole('status')).toContainText('Couldn’t load Green Bay Packers players')
  await expect(panel.getByLabel('Compare with')).toBeDisabled()
  await expect(panel.getByRole('button', { name: 'Swap players' })).toBeDisabled()
  await expect(panel.locator('.pi-versus')).toHaveCount(0)
  available = true
  await panel.getByRole('button', { name: 'Retry' }).click()
  await expect(panel.locator('.pi-versus b')).toHaveText(['Caleb Williams', 'Taylor Green'])
  await expect(panel.getByLabel('Compare with')).toBeEnabled()
})

test('a category missing from the rival roster leaves an explicit empty comparison', async ({ page }) => {
  const panel = await visit(page)
  await panel.getByLabel('Player comparison category').selectOption('Receiving')
  await expect(panel.getByLabel('Player comparison category')).toHaveValue('Receiving')
  await panel.getByLabel('Player B team').selectOption('nfl-9')
  await expect(panel.getByRole('status')).toContainText('No receiving stats for the Packers this season')
  await expect(panel.locator('.pi-versus')).toHaveCount(0)
  await panel.getByLabel('Player B team').selectOption('bears')
  await expect(panel.locator('.pi-versus b')).toHaveCount(2)
})

test('player profile opens comparisons and per-game mode uses each player’s own denominator', async ({ page }) => {
  const panel = await visit(page)
  await page.getByRole('button', { name: 'Player profile' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Compare players' }).click()
  await expect(panel).toBeFocused()
  await chooseRival(panel)
  await panel.getByLabel('Per game').check()
  await expect(panel.locator('.pi-versus > div').filter({ hasText: 'YDS/G' }).locator('strong')).toHaveText([calebYdsPerGame, '185.50'])
  await expect(panel.locator('.pi-versus > div').filter({ hasText: 'CMP%' }).locator('strong')).toHaveText([calebCmpPct, '71.8%'])
  await panel.getByRole('button', { name: 'By game' }).click()
  await panel.getByLabel('Player comparison range').selectOption('5')
  await expect(panel.getByRole('slider')).toHaveAttribute('max', '5')
  await panel.getByRole('slider').press('Home')
  await expect(panel.locator('.compare-scrub label span')).toHaveText([`Week ${calebLast5Start.week} · ${calebLast5Start.opponent}`, 'Week 1 · DET'])
})
