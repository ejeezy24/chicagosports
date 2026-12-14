import test from 'node:test'
import assert from 'node:assert/strict'
import { getPlayerDirectory, getRoster, getSchedule } from '../src/api.js'
import { currentSeasonFor } from '../src/seasons.js'
import { leagueClubs } from '../src/leagueClubs.js'
import history from '../api/nba-history.js'

const club = (league, abbr) => leagueClubs({ league }).find(team => team.abbr === abbr)
const json = value => new Response(JSON.stringify(value), { status: 200 })

test('league directories send club-specific identifiers for all current opponents', async t => {
  for (const league of ['nfl', 'mlb', 'nhl', 'nba']) {
    const year = currentSeasonFor({ league })
    for (const team of leagueClubs({ league }).filter(club => club.key.startsWith(league + '-'))) {
      const mock = t.mock.method(globalThis, 'fetch', async path => {
        const { pathname, searchParams } = new URL(path, 'http://localhost')
        if (league === 'nfl') {
          assert.equal(pathname, '/api/nfl-player-stats')
          assert.equal(searchParams.get('weekly'), '1')
          assert.equal(searchParams.get('team'), team.abbr)
          return json({ team: team.abbr, season: year, players: [{}] })
        }
        if (league === 'mlb') {
          assert.equal(pathname, '/mlbstats/api/v1/teams/' + team.mlbId + '/roster')
          assert.equal(searchParams.get('season'), String(year))
          return json({ teamId: +team.mlbId })
        }
        if (league === 'nhl') {
          const season = String(year - 1) + year
          assert.equal(pathname, '/nhlweb/v1/club-stats/' + team.abbr + '/' + season + '/2')
          return json({ skaters: [], season })
        }
        assert.ok(pathname.endsWith('/teams/' + team.espnId + '/roster') ||
          (pathname === '/api/nba-history' && searchParams.get('teamId') === team.nbaId))
        assert.equal(searchParams.get('season'), String(year))
        return json({ team: { id: team.espnId }, season: { year } })
      })
      assert.ok(await getPlayerDirectory(team, year), team.name)
      assert.equal(mock.mock.callCount(), 1, team.name)
      mock.mock.restore()
    }
  }
})

test('no requests for unsupported seasons or missing opponent IDs', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => json({}))
  assert.equal(await getPlayerDirectory(club('nba', 'LAL'), 1996), null)
  assert.equal(await getPlayerDirectory(club('nhl', 'SEA'), 2021), null)
  assert.equal(await getPlayerDirectory({ ...club('nba', 'LAL'), nbaId: null }, 2024), null)
  assert.deepEqual((await getPlayerDirectory(club('nfl', 'GB'), 1998)).players, [])
  assert.equal(fetch.mock.callCount(), 0)
})

test('opponent history bypasses Chicago snapshots and rejects mismatched club and season responses', async t => {
  const lakers = club('nba', 'LAL')
  const mock = t.mock.method(globalThis, 'fetch', async path => {
    const url = new URL(path, 'http://localhost')
    assert.equal(url.pathname, '/api/nba-history')
    assert.equal(url.searchParams.get('teamId'), lakers.nbaId)
    if (url.searchParams.get('mode') === 'roster') return json({ teamId: lakers.nbaId, roster: [] })
    return json(url.searchParams.get('season') === '2022'
      ? { teamId: '1610612741', players: [{}] }
      : { teamId: lakers.nbaId, season: '2021-22', players: [{}] })
  })
  assert.equal(await getPlayerDirectory(lakers, 2022), null)
  assert.equal(await getPlayerDirectory(lakers, 2023), null)
  assert.equal((await getRoster(lakers, 2024)).teamId, lakers.nbaId)
  assert.equal(mock.mock.callCount(), 3)
})

test('historical NBA opponent requests match the saved season units and only return that club', async t => {
  const lakers = club('nba', 'LAL')
  const mock = t.mock.method(globalThis, 'fetch', async path => {
    const { searchParams } = new URL(path)
    assert.equal(searchParams.get('TeamID'), lakers.nbaId)
    assert.equal(searchParams.get('Period'), '0')
    assert.equal(searchParams.get('Season'), '2025-26')
    assert.equal(searchParams.get('PerMode'), 'Totals')
    return json({ resultSets: [{ name: 'LeagueDashPlayerStats', headers: ['TEAM_ID', 'PLAYER_ID'],
      rowSet: [['1610612741', 1], [lakers.nbaId, 2]] }] })
  })
  const request = { url: '/api/nba-history?mode=stats&season=2026&teamId=' + lakers.nbaId, headers: {} }
  const payload = await history(request, { setHeader() {}, end: JSON.parse })
  assert.equal(mock.mock.callCount(), 1)
  assert.equal(payload.teamId, lakers.nbaId)
  assert.equal(payload.perMode, 'Totals')
  assert.deepEqual(payload.players, [{ TEAM_ID: lakers.nbaId, PLAYER_ID: 2 }])
})

test('FiveThirtyEight aliases remain separate from weekly NFL codes and the ESPN 2021 schedule', async t => {
  t.mock.method(globalThis, 'fetch', async path => json({ path }))
  for (const [abbr, archive] of [['LA', 'LAR'], ['WAS', 'WSH'], ['LV', 'OAK']]) {
    const team = club('nfl', abbr)
    assert.ok((await getSchedule(team, 2020)).path.includes('team=' + archive))
    assert.ok((await getSchedule(team, 2021)).path.includes('/teams/' + team.espnId + '/schedule?season=2021'))
  }
})
