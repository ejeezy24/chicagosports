import test from 'node:test'
import assert from 'node:assert/strict'
import { playerGroups, statNumber, sortPlayers, parsePlayerLog } from '../src/playerInsights.js'
import { footballWeeks } from '../src/nflWeekly.js'
import { teamByKey } from '../src/teams.js'
import bears from '../public/data/players/bears-2026.json' with { type: 'json' }
import past from '../public/data/players/bears-2025.json' with { type: 'json' }
import tracking from '../src/bearsTracking.json' with { type: 'json' }

test('weekly football stats count unique Chicago regular season appearances and keep unreported stats blank', () => {
  const csv = [
    'season,season_type,week,team,opponent_team,player_id,player_display_name,attempts,passing_yards,passing_epa,pt_long',
    '2026,REG,2,CHI,MIN,a,First Player,4,24,-1.25,38',
    '2026,REG,1,CHI,DET,a,First Player,3,28,2.25,37',
    '2026,REG,2,CHI,MIN,a,First Player,4,24,-1.25,38',
    '2026,REG,3,NYJ,BUF,a,First Player,2,42,2.25,43',
    '2026,POST,19,CHI,GB,a,First Player,4,50,3.25,58',
    '2025,REG,1,CHI,GB,a,First Player,4,19,8.25,55',
  ].join('\n')
  const parsed = footballWeeks(csv, 'CHI', 2026)
  const [row] = parsed.players
  assert.equal(row.games, 2)
  assert.deepEqual(row.log.map(g => g.week), [1, 2])
  assert.equal(row.passing_yards, 52)
  assert.equal(row.pt_long, 38)
  assert.equal(row.passing_epa, 1)
  assert.equal(row.passing_first_downs, undefined)
})

test('Chicago tracking samples join to real weekly logs and totals, including games without tracking', () => {
  for (const d of [bears, past]) {
    const groups = playerGroups(d, teamByKey('bears'))
    assert.equal(groups.length, 6)
    for (const [category, stats] of Object.entries(tracking.seasons[d.season])) {
      const group = groups.find(g => g.name === category)
      for (const [id, weeks] of Object.entries(stats)) {
        const player = group.rows.find(p => p.id === id)
        assert.ok(player)
        for (const [week, values] of Object.entries(weeks)) {
          const game = player.log.find(g => g.week === +week)
          assert.ok(game)
          assert.equal(values.length, 5)
          assert.ok(Number.isFinite(values[1]))
          if (category === 'Rushing') assert.equal(game.stats.YDS, values[0])
          if (category === 'Passing') assert.ok(Math.abs(game.stats.CMP * 100 / game.stats.ATT - values[0]) < .01)
        }
      }
    }
    for (const g of groups) for (const row of g.rows) assert.equal(row.values.length, g.columns.length)
  }
})

test('Chicago player sorting understands percentages, signed stats and clocks and keeps missing rows last', () => {
  assert.equal(statNumber('1,134'), 1134)
  assert.equal(statNumber('61.1%'), 61.1)
  assert.equal(statNumber('17:30'), 17.5)
  const rows = ['—', '-1', '0', '3'].map(v => ({ values: [v] }))
  assert.deepEqual(sortPlayers(rows, 0, false).map(r => r.values[0]), ['-1', '0', '3', '—'])
  assert.deepEqual(sortPlayers(rows, 0).map(r => r.values[0]), ['3', '0', '-1', '—'])
})

test('game logs exclude a prior club, other seasons, and non-regular games', () => {
  const game = { team: { id: 112 }, date: '2026-09-01', season: '2026', gameType: 'R', stat: { homeRuns: 3 } }
  const mlb = { stats: [{ splits: [game, { ...game, season: '2025' }, { ...game, gameType: 'P' }, { ...game, team: { id: 100 } }] }] }
  const hitting = parsePlayerLog(mlb, teamByKey('cubs'), 2026, 'Hitting')
  assert.equal(hitting.length, 1)
  assert.equal(hitting[0].stats.HR, 3)
  const hockey = { seasonId: 20262027, gameTypeId: 2, gameLog: [{ teamAbbrev: 'CHI', gameDate: game.date, shotsAgainst: 37, goalsAgainst: 2 }] }
  assert.equal(parsePlayerLog(hockey, teamByKey('blackhawks'), 2027, 'Goalies')[0].stats.SV, 35)
  assert.deepEqual(parsePlayerLog(hockey, teamByKey('blackhawks'), 2026, 'Goalies'), [])
  const nba = { labels: ['PTS'], events: { one: { gameDate: '2026-12-03T01:22:00Z', homeTeamId: '4' } },
    seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ events: [{ eventId: 'one', stats: ['24'] }] }] }] }
  assert.equal(parsePlayerLog(nba, teamByKey('bulls'), 2027, 'Per game')[0].stats.PTS, 24)
  assert.deepEqual(parsePlayerLog(nba, teamByKey('bulls'), 2025, 'Per game'), [])
})
