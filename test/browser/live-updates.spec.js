import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { snapshotFor } from '../../src/resultsSnapshot.js'
import { teamByKey } from '../../src/teams.js'

const bears = teamByKey('bears')
const baseGames = snapshotFor(bears, 2026)
const baseWeekly = JSON.parse(readFileSync(new URL('../../public/data/players/bears-2026.json', import.meta.url)))
const caleb = baseWeekly.players.find(p => p.player_display_name === 'Caleb Williams')

const week17 = {
  id: '401873169',
  season: 2026,
  seasonType: 2,
  date: '2027-01-03T21:25:00Z',
  week: 17,
  home: true,
  neutral: false,
  usId: '3',
  opponent: { id: '8', name: 'Lions', fullName: 'Detroit Lions', abbr: 'DET', logo: null },
  ourScore: '24',
  theirScore: '17',
  result: 'W',
  state: 'post',
  completed: true,
  detail: 'Final',
  timeTbd: false,
  venue: 'Soldier Field',
  venueCity: 'Chicago, IL',
}

const week17Summary = {
  header: {
    id: '401873169',
    season: { year: 2026, type: 2 },
    competitions: [{
      status: { type: { completed: true } },
      competitors: [
        { team: { id: '3' }, score: '24', linescores: ['7', '7', '3', '7'].map(displayValue => ({ displayValue })) },
        { team: { id: '8' }, score: '17', linescores: ['3', '7', '7', '0'].map(displayValue => ({ displayValue })) },
      ],
    }],
  },
  boxscore: {
    teams: [
      {
        team: { id: '3' },
        statistics: Object.entries({
          thirdDownEff: '6-12', fourthDownEff: '1-1', redZoneAttempts: '2-3',
          firstDowns: '20', totalOffensivePlays: '57', totalYards: '350',
          netPassingYards: '230', rushingYards: '120',
          rushingAttempts: '25', completionAttempts: '20/30',
          sacksYardsLost: '2-14', turnovers: '1',
          interceptions: '1', fumblesLost: '0',
        }).map(([name, displayValue]) => ({ name, displayValue })),
      },
      {
        team: { id: '8' },
        statistics: Object.entries({
          thirdDownEff: '5-11', fourthDownEff: '0-1', redZoneAttempts: '2-2',
          firstDowns: '17', totalOffensivePlays: '53', totalYards: '290',
          netPassingYards: '195', rushingYards: '95',
          rushingAttempts: '22', completionAttempts: '18/28',
          sacksYardsLost: '3-21', turnovers: '2',
          interceptions: '1', fumblesLost: '1',
        }).map(([name, displayValue]) => ({ name, displayValue })),
      },
    ],
  },
}

const liveImpact = {
  url: 'https://example.com/pbp2026.csv.gz',
  meta: {
    schemaVersion: 1,
    capturedAt: '2027-01-04T06:00:00Z',
    sourceUrls: ['https://example.com/pbp2026.csv.gz'],
    coverage: [{ teamKey: 'bears', season: 2026, seasonType: 2, gameCount: 1, latestGame: { id: '2026-W17', date: '2027-01-03', week: 17 } }],
  },
  games: {
    17: {
      date: '2027-01-03',
      opponent: 'DET',
      scored: 24,
      allowed: 17,
      drives: { 1: 'Touchdown' },
      plays: Array.from({ length: 65 }, (_, i) => [
        i < 60 ? 1 : 4, '05:00', 1, 1, 10, 'P', 'C.Williams → R.Odunze', 8,
        0.5, 0.56, i < 64 ? 21 : 24, 17, 0.45, 0.1, 60, 1,
      ]),
    },
  },
}

const livePassing = {
  asOf: '2027-01-04T06:00:00Z',
  source: 'https://github.com/nflverse/nflverse-data/releases/download/nextgen_stats/',
  season: 2026,
  weeks: [{
    week: 17,
    opponent: 'DET',
    name: 'Caleb Williams',
    jersey: '18',
    time: 2.75,
    depth: 8.5,
    cpoe: 4.167,
    expected: 62.5,
    tight: 14.0,
    distance: 48.2,
    completions: 20,
    attempts: 30,
    yards: 230,
    touchdowns: 2,
    picks: 1,
    throws: [
      ['r', 12, 'TD', 'R.Odunze', 4, '02:00', 12, 2.1],
      ['l', 6, 'C', 'D.Moore', 1, '10:00', 9, 0.4],
    ],
  }],
}

const liveTracking = {
  asOf: '2027-01-04T06:00:00Z',
  source: 'https://github.com/nflverse/nflverse-data/releases/download/nextgen_stats/',
  season: 2026,
  tracking: {
    Passing: {
      [caleb.player_id]: { 17: [66.667, 62.5, 2.75, 8.5, 14.0] },
    },
  },
}

const liveWeeklyPlayers = {
  ...baseWeekly,
  through: 17,
  players: baseWeekly.players.map(player => player.player_id === caleb.player_id ? {
    ...player,
    games: player.games + 1,
    completions: player.completions + 20,
    attempts: player.attempts + 30,
    passing_yards: player.passing_yards + 230,
    passing_tds: player.passing_tds + 2,
    passing_interceptions: player.passing_interceptions + 1,
    log: [...player.log, {
      week: 17,
      opponent: 'DET',
      stats: { completions: 20, attempts: 30, passing_yards: 230, passing_tds: 2, passing_interceptions: 1, passing_epa: 6.4 },
    }],
  } : player),
}

async function mockWeek17Routes(page, { scheduleGames = [...baseGames, week17], scoreboard = null } = {}) {
  await page.clock.install({ time: new Date('2027-01-04T12:00:00Z') })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/i/teamlogos/**', route => route.abort())
  await page.route('https://static.www.nfl.com/**', route => route.abort())
  await page.route('**/espn/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.includes('/schedule')) {
      return route.fulfill({ json: { games: typeof scheduleGames === 'function' ? scheduleGames(url) : scheduleGames } })
    }
    if (url.pathname.includes('/summary') && url.searchParams.get('event') === '401873169') {
      return route.fulfill({ json: week17Summary })
    }
    if (url.pathname.includes('/scoreboard') && scoreboard) {
      return route.fulfill({ json: typeof scoreboard === 'function' ? scoreboard(url) : scoreboard })
    }
    return route.fulfill({ json: { events: [], team: {} } })
  })
  await page.route('**/api/nfl-bears-analytics**', route => {
    const kind = new URL(route.request().url()).searchParams.get('kind')
    if (kind === 'impact') return route.fulfill({ json: liveImpact })
    if (kind === 'passing') return route.fulfill({ json: livePassing })
    if (kind === 'tracking') return route.fulfill({ json: liveTracking })
    return route.fulfill({ status: 400, json: {} })
  })
  await page.route('**/api/nfl-player-stats**', route => route.fulfill({ json: liveWeeklyPlayers }))
}

test('newly completed Bears Week 17 updates Overview, Efficiency, QuarterMatrix, Impact, Passing, TeamStats, and PlayerTracking', async ({ page }) => {
  const totalGames = baseGames.length + 1
  const wins = baseGames.filter(g => g.result === 'W').length + 1
  const losses = totalGames - wins

  await mockWeek17Routes(page)
  await page.goto('/?team=bears&season=2026&tab=overview')

  await expect(page.locator('#panel-overview .kpi-record')).toContainText(`${wins}–${losses}`)
  await expect(page.locator('.bears-efficiency')).toContainText(`${totalGames} of ${totalGames} games`)
  await expect(page.locator('.quarter-headings')).toContainText('W17')
  await expect(page.locator('.impact-card')).toContainText('Play-by-play through Week 17')
  await expect(page.locator('.pass-card select option:checked')).toHaveText('Wk 17 · DET · Caleb Williams')

  await page.goto('/?team=bears&season=2026&tab=stats')
  await expect(page.locator('#panel-stats')).toContainText(`${totalGames} of ${totalGames} ESPN box scores`)

  await page.goto('/?team=bears&season=2026&tab=players')
  await expect(page.locator('.pi-track-plot button').last()).toContainText('W17')
})

test('live game transitioning to final on scoreboard triggers immediate schedule refresh and chart update', async ({ page }) => {
  const liveWeek17 = {
    ...week17,
    state: 'in',
    completed: false,
    result: null,
    ourScore: '17',
    theirScore: '17',
    detail: 'Q4 0:12',
  }
  let scheduleCalls = 0
  let scoreboardFinal = false

  await mockWeek17Routes(page, {
    scheduleGames: () => {
      scheduleCalls++
      return scoreboardFinal ? [...baseGames, week17] : [...baseGames, liveWeek17]
    },
    scoreboard: () => {
      scoreboardFinal = true
      return {
        events: [{
          id: '401873169',
          competitions: [{
            status: { type: { state: 'post', completed: true, shortDetail: 'Final' } },
            competitors: [
              { team: { id: '3' }, score: '24' },
              { team: { id: '8' }, score: '17' },
            ],
          }],
        }],
      }
    },
  })

  const totalGames = baseGames.length + 1
  const wins = baseGames.filter(g => g.result === 'W').length + 1
  const losses = totalGames - wins

  await page.goto('/?team=bears&season=2026&tab=overview')
  await expect(page.locator('#panel-overview .kpi-record')).toContainText(`${wins}–${losses}`)
  await expect(page.locator('.bears-efficiency')).toContainText(`${totalGames} of ${totalGames} games`)
  expect(scheduleCalls).toBeGreaterThanOrEqual(2)
})
