import { expect, test } from '@playwright/test'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { TEAMS } from '../../src/teams.js'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T18:00:00Z'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/espn/**', (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    const team = TEAMS.find((club) => pathname.endsWith(`/${club.league}/teams/${club.espnId}/schedule`))
    if (team) return route.fulfill({ json: { games: snapshotFor(team, searchParams.get('season')) } })
    return route.fulfill({ json: { events: [], team: {} } })
  })
})

test('the clubhouse opens on analytics and follows team, season and history changes', async ({ page }) => {
  await page.goto('/?team=cubs')
  const record = page.locator('#panel-overview .kpi-record')
  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  await expect(record).toContainText(/89[–-]73/)
  await page.getByRole('button', { name: 'Chicago White Sox', exact: true }).click()
  await expect(record).toContainText(/84[–-]78/)
  await expect(page).toHaveURL(/team=whitesox&season=2026&tab=overview/)
  await page.locator('#season').selectOption('2025')
  await expect(record).toContainText(/60[–-]102/)
  await expect(page).toHaveURL(/team=whitesox&season=2025&tab=overview/)
  await page.goBack()
  await expect(page.locator('#season')).toHaveValue('2026')
  await expect(record).toContainText(/84[–-]78/)
})

test('switching from current baseball to basketball uses the current split season', async ({ page }) => {
  await page.goto('/?team=cubs')
  await expect(page.locator('#season')).toHaveValue('2026')
  await page.getByRole('button', { name: 'Chicago Bulls', exact: true }).click()
  await expect(page.locator('#season')).toHaveValue('2027')
  await expect(page.locator('#season option:checked')).toHaveText(/2026[–-]27/)
  await expect(page).toHaveURL(/team=bulls&season=2027&tab=overview/)
  const games = snapshotFor(TEAMS.find(team => team.key === 'bulls'), 2027)
  const wins = games.filter(game => game.result === 'W').length
  await expect(page.locator('#panel-overview .kpi-record')).toContainText(`${wins}–${games.length - wins}`)
})

test('the More menu opens the club archive and closes after selection', async ({ page }) => {
  await page.route('**/mlbstats/**', route => route.fulfill({ json: { roster: [] } }))
  await page.goto('/?team=cubs')
  const menu = page.locator('.views-menu')
  await menu.locator('summary').click()
  await menu.getByRole('button', { name: 'Chicago archive' }).click()
  await expect(menu).not.toHaveAttribute('open', '')
  await expect(page).toHaveURL(/team=cubs&season=2026&tab=archive/)
  await expect(page.locator('#panel-archive').getByRole('button', { name: 'Season story' })).toHaveAttribute('aria-pressed', 'true')
})

test('a recent result opens its exact game in the selected season schedule', async ({ page }) => {
  const latest = snapshotFor(TEAMS.find(team => team.key === 'cubs'), 2026).at(-1)
  await page.goto('/?team=cubs')
  await page.locator('#panel-overview button.recent-result').first().click()
  await expect(page).toHaveURL(url =>
    url.searchParams.get('team') === 'cubs' && url.searchParams.get('season') === '2026'
    && url.searchParams.get('tab') === 'schedule' && url.searchParams.get('game') === latest.id)
  const expanded = page.locator('#panel-schedule .game.is-open')
  await expect(expanded.locator('.g-opp .name')).toContainText(latest.opponent.name)
  await expect(expanded.locator('.g-result .score')).toHaveText(`${latest.ourScore}–${latest.theirScore}`)
})

// Both the local proxy and direct ESPN fallback use this path.
const cubsSchedule = '**/apis/site/v2/sports/baseball/mlb/teams/16/schedule**'

test('a schedule outage keeps saved results available with a source label', async ({ page }) => {
  const paths = new Set()
  await page.route(cubsSchedule, route => {
    const url = new URL(route.request().url())
    paths.add(url.pathname.startsWith('/espn/') ? 'proxy' : 'direct')
    return route.fulfill({ status: 503, json: {} })
  })
  await page.goto('/?team=cubs')
  const panel = page.locator('#panel-overview')
  await expect.poll(() => [...paths]).toEqual(['proxy'])
  await expect(panel).toContainText('Saved results')
  await expect(panel.locator('.kpi-record')).toContainText(/89[–-]73/)
  await expect(panel.getByRole('slider')).toHaveCount(2)
})

test('an empty live schedule falls back to exact-scope saved results with a status notice', async ({ page }) => {
  await page.route(cubsSchedule, route => route.fulfill({ json: { events: [] } }))
  await page.goto('/?team=cubs')
  const panel = page.locator('#panel-overview')
  await expect(panel).toContainText('Live schedule returned no games; showing saved results')
  await expect(panel).toContainText('captured')
  await expect(panel.getByRole('button', { name: 'Refresh results' })).toBeVisible()
  await expect(panel.locator('.kpi-record')).toContainText(/89[–-]73/)
})

test('spoiler-free mode hides the record and plots until this season is revealed', async ({ page }) => {
  await page.goto('/?team=cubs')
  const panel = page.locator('#panel-overview')
  const reveal = panel.getByRole('button', { name: 'Reveal season analytics' })
  await expect(panel.locator('.kpi-record')).toBeVisible()
  await page.getByRole('checkbox', { name: /Spoiler-free/ }).check()
  await expect(reveal).toBeVisible()
  await expect(panel).not.toContainText(/89[–-]73/)
  await expect(panel.getByRole('slider')).toHaveCount(0)
  await reveal.click()
  await expect(panel.locator('.kpi-record')).toContainText(/89[–-]73/)
  await expect(panel.getByRole('slider')).toHaveCount(2)
  await page.locator('#season').selectOption('2025')
  await expect(reveal).toBeVisible()
  await expect(panel).not.toContainText(/92[–-]70/)
})

test('chart controls change the data range and keyboard navigation describes each point', async ({ page }) => {
  await page.goto('/?team=cubs')
  const panel = page.locator('#panel-overview')
  const plots = panel.getByRole('slider')
  const range = panel.getByRole('combobox', { name: 'Performance range' })
  const grouping = panel.getByRole('combobox', { name: 'Scoring breakdown' })
  await expect(plots).toHaveCount(2)
  const expectPoints = async (plot, count) => {
    const min = Number(await plot.getAttribute('aria-valuemin'))
    await expect(plot).toHaveAttribute('aria-valuemax', String(min + count - 1))
  }
  await range.selectOption('30')
  await expectPoints(plots.first(), 30)
  await range.selectOption('10')
  await expectPoints(plots.first(), 10)
  await grouping.selectOption('recent')
  await expectPoints(plots.last(), 10)
  await grouping.selectOption('venue')
  // The Cubs had one neutral-site game in addition to home and away dates.
  await expectPoints(plots.last(), 3)
  for (const plot of [plots.first(), plots.last()]) {
    await plot.focus()
    await plot.press('Home')
    const min = Number(await plot.getAttribute('aria-valuemin'))
    await expect(plot).toHaveAttribute('aria-valuenow', String(min))
    await expect(plot).toHaveAttribute('aria-valuetext', /\S+/)
    const first = await plot.getAttribute('aria-valuetext')
    await plot.press('ArrowRight')
    await expect(plot).toHaveAttribute('aria-valuenow', String(min + 1))
    await expect(plot).not.toHaveAttribute('aria-valuetext', first)
    await plot.press('ArrowLeft')
    await expect(plot).toHaveAttribute('aria-valuetext', first)
  }
  await range.selectOption('all')
  await expectPoints(plots.first(), 162)
  await grouping.selectOption('month')
  await expectPoints(plots.last(), 7)
})

for (const width of [320, 390, 1440]) {
  test(`overview charts fit the viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/?team=cubs')
    const plots = page.locator('#panel-overview .analytics-plot[role=slider]')
    await expect(plots).toHaveCount(2)
    await page.evaluate(() => document.fonts.ready)
    for (const plot of [plots.first(), plots.last()]) {
      await expect(plot).toBeVisible()
      const bounds = await plot.boundingBox()
      expect(bounds.x).toBeGreaterThanOrEqual(0)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}

test('the trend opens a selected game and explains expected wins on demand', async ({ page }) => {
  const first = snapshotFor(TEAMS[0], 2026)[0]
  await page.goto('/?team=cubs')
  const trend = page.getByRole('slider').first()
  await trend.hover({ position: { x: 1, y: 20 } })
  await expect(trend.locator('.plot-tip')).toContainText('Game 1 ')
  await trend.click({ position: { x: 1, y: 20 } })
  await expect(page).toHaveURL(url => url.searchParams.get('game') === first.id)
  await page.goBack()
  await expect(trend).toBeVisible()
  await page.getByRole('button', { name: 'How expected wins are calculated' }).click()
  await expect(page.locator('#stat-notes')).toHaveAttribute('open', '')
  await expect(page.locator('#stat-notes')).toContainText('1.83')
})

test('club changes after Back preserve history and archived years survive different cutoffs', async ({ page }) => {
  await page.goto('/?team=cubs&season=2002&tab=overview')
  await page.getByRole('button', { name: 'Chicago Bulls', exact: true }).click()
  await expect(page).toHaveURL(/team=bulls&season=2002&tab=overview&older=1/)
  await page.goBack()
  await expect(page.locator('#season')).toHaveValue('2002')
  await page.getByRole('button', { name: 'Chicago White Sox', exact: true }).click()
  await expect(page).toHaveURL(/team=whitesox&season=2002/)
  await page.goBack()
  await expect(page).toHaveURL(/team=cubs&season=2002/)
})
