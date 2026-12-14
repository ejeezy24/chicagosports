import { expect, test } from '@playwright/test'

async function visit(page, tab, data) {
  await page.clock.setFixedTime(new Date('2026-12-13T18:00:00Z'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 800 })
  await page.route('**/espn/**', route => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ json: path.endsWith('/' + tab) ? data : { events: [] } })
  })
  await page.route('**/i/teamlogos/**', route => route.abort())
  await page.route('**/api/**', route => route.fulfill({ json: {} }))
  await page.goto('/?team=bears&season=2026&tab=' + tab)
}

test('roster charts combine with search, clear the filters and open player profiles', async ({ page }) => {
  await visit(page, 'roster', {
    season: { year: 2026 },
    athletes: [
      { position: 'offense', items: [
        { id: 1, fullName: 'Caleb Williams', age: 25, jersey: '18', position: { abbreviation: 'QB' }, college: { name: 'USC' } },
        { id: 2, fullName: 'Wide Receiver', age: 28, jersey: 0, position: { abbreviation: 'WR' } },
      ] },
      { position: 'defense', items: [{ id: 3, fullName: 'Line Backer', position: { abbreviation: 'LB' } }] },
    ],
  })
  const directory = page.locator('.roster-directory')
  const cards = directory.locator('.roster-person')
  await expect(cards).toHaveCount(3)
  await expect(cards.nth(1)).toContainText('#0')
  await page.getByRole('button', { name: /^Offense/ }).press('Enter')
  await expect(cards).toHaveCount(2)
  await page.getByRole('button', { name: /^QB,/ }).press('Space')
  await expect(cards).toHaveCount(1)
  await page.getByLabel('Filter players').fill('USC')
  await expect(cards.first()).toContainText('Caleb Williams')
  await page.getByLabel('Filter players').fill('unlisted')
  await expect(directory).toContainText('No players match')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByRole('button', { name: 'Age', exact: true }).click()
  await page.getByRole('button', { name: /^Age 23–25/ }).press('Enter')
  await expect(cards).toHaveCount(1)
  await expect(page.locator('.roster-bars')).toHaveAttribute('data-entered', 'static')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByRole('button', { name: 'Open Caleb Williams season profile' }).press('Enter')
  await expect(page).toHaveURL(/tab=players/)
})

function entry(id, displayName, abbreviation, stats) {
  return {
    team: { id, displayName, abbreviation },
    stats: Object.entries(stats).map(([name, value]) => ({ name, displayValue: String(value) })),
  }
}

test('standings lead with Chicago’s division and compare other teams by keyboard', async ({ page }) => {
  await visit(page, 'standings', { season: { year: 2026 }, children: [
    { name: 'AFC East', standings: { entries: [entry(2, 'Buffalo Bills', 'BUF', { wins: 8, losses: 4 })] } },
    { name: 'NFC North', standings: { entries: [
      entry(9, 'Green Bay Packers', 'GB', { wins: 7, losses: 5, pointsFor: 272, pointsAgainst: 267, Home: '3-3' }),
      entry(3, 'Chicago Bears', 'CHI', { wins: 10, losses: 2, pointsFor: 328, pointsAgainst: 241, Home: '6-1' }),
      entry(8, 'Detroit Lions', 'DET', { wins: 9, losses: 3, pointsFor: 343, pointsAgainst: 271, Home: '4-1-1' }),
    ] } },
  ] })
  const sections = page.locator('.standings-division')
  await expect(sections.first().locator('h3')).toHaveText('NFC North')
  await expect(page.locator('.standings-bars')).toContainText('75.0%')
  await expect(page.locator('.standings-bars')).toContainText('85.7%')
  await page.getByRole('button', { name: 'Compare with Green Bay Packers' }).press('Enter')
  await expect(page.getByLabel('Compare with', { exact: true })).toHaveValue('9')
  await expect(page.locator('.standings-bars')).toContainText('50.0%')
  await expect(page.locator('.standings-bars')).toHaveAttribute('data-entered', 'static')
  await page.getByLabel('Compare with', { exact: true }).selectOption('2')
  await expect(page.locator('.standings-bars')).toContainText('66.7%')
  await sections.first().getByRole('button', { name: 'Sort by Wins' }).press('Enter')
  await expect(sections.first().locator('tbody tr').first()).toContainText('Chicago Bears')
  await sections.first().getByRole('button', { name: 'Sort by Wins' }).press('Enter')
  await expect(sections.first().locator('tbody tr').first()).toContainText('Green Bay Packers')
  await page.getByLabel('Show standings for').selectOption('AFC East')
  await expect(sections).toHaveCount(1)
  await expect(sections).toContainText('Buffalo Bills')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('standings suppress an explicit season mismatch', async ({ page }) => {
  await visit(page, 'standings', { standings: { season: 2025, entries: [entry(3, 'Chicago Bears', 'CHI', { wins: 10 })] } })
  await expect(page.locator('.club-panels')).toContainText('No standings published for 2026')
  await expect(page.locator('.standings-ledger')).toHaveCount(0)
})
