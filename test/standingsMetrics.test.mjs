import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareStandings, sortStandings } from '../src/standingsMetrics.js'
import { teamByKey } from '../src/teams.js'

function standing(team, season, stats) {
  const club = teamByKey(team)
  const data = { standings: { season, entries: [{
    team: { id: club.espnId, displayName: club.name },
    stats: Object.entries(stats).map(([name, value]) => ({ name, displayValue: String(value) })),
  }] } }
  return prepareStandings(data, club, season)[0].rows[0]
}

test('hockey standings count overtime losses and historical ties separately', () => {
  const nhl = standing('blackhawks', 2027, { wins: 12, losses: 20, otLosses: 2, points: 26, gamesPlayed: 34,
    pointsFor: 83, pointsAgainst: 132, Home: '8-8-1', Road: '4-12-1' })
  assert.equal(nhl.record, '12–20–2')
  assert.equal(nhl.race, 26)
  assert.equal(nhl.forRate, 83 / 34)
  assert.equal(nhl.values.home, 8 / 17)
  const older = standing('blackhawks', 2004, { wins: 20, losses: 43, ties: 11, otLosses: 8, points: 59,
    gamesPlayed: 82, Home: '13-17-5' })
  assert.equal(older.record, '20–43–11–8')
  assert.equal(older.values.home, null)
})

test('baseball uses played games and total run differential, ignoring NFL and NHL fields', () => {
  const cubs = standing('cubs', 1985, { wins: 77, losses: 84, gamesPlayed: 162, pointsFor: 686, pointsAgainst: 729,
    differential: '-0.3', points: '-3.5', OTLosses: 9 })
  assert.equal(cubs.record, '77–84')
  assert.equal(cubs.forRate, 686 / 161)
  assert.equal(cubs.values.margin, -43)
  assert.equal(cubs.values.points, null)
})

test('tie-adjusted football splits preserve zero rates and omit missing records when sorting', () => {
  const full = standing('bears', 2026, { wins: 1, losses: 2, ties: 1, Home: '1-0-1', Road: '0-2' })
  const empty = standing('bears', 2026, { Home: '0-0', Road: '-' })
  assert.equal(full.race, 1.5 / 4)
  assert.equal(full.values.home, .75)
  assert.equal(full.values.away, 0)
  assert.equal(empty.values.home, null)
  assert.equal(empty.forRate, null)
  for (const direction of ['ascending', 'descending']) {
    assert.deepEqual(sortStandings([empty, full], 'away', direction), [full, empty])
  }
})
