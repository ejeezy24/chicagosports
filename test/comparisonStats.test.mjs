import test from 'node:test'
import assert from 'node:assert/strict'
import { appearanceRows, matchingLogs, playerComparison } from '../src/playerComparison.js'
import { compareCategory, validTeamFeed } from '../src/teamStatComparison.js'

const side = (name, columns, values) => {
  const player = { values }
  return { player, group: { name, columns, metrics: columns, rows: [player] } }
}

test('player comparisons align by key, normalize counts and leave rates and missing values intact', () => {
  const a = side('Passing', ['YDS', 'EPA', 'CMP%', 'G', 'TD'], ['1,000', '-2.5', '71.5%', '4', '10'])
  const b = side('Passing', ['G', 'CMP%', 'EPA', 'YDS'], ['8', '59%', '—', '2,100'])
  const rows = playerComparison([a, b], true)
  assert.deepEqual(rows.map(r => r.key), ['YDS', 'EPA', 'CMP%', 'G'])
  assert.deepEqual(rows[0].values, [250, 262.5])
  assert.equal(rows[0].ceiling, 262.5)
  assert.deepEqual(rows[1].values, [-.625, null])
  assert.equal(rows[1].radar, false)
  assert.deepEqual(rows[2].raw, ['71.5%', '59%'])
  assert.deepEqual(rows[3].values, [4, 8])
})

test('inning suffixes are outs and skater goals are separate from games played', () => {
  const arms = ['4.1', '4.2'].map(n => side('Pitching', ['IP'], [n]))
  assert.deepEqual(playerComparison(arms)[0].values, [13 / 3, 14 / 3])
  const wings = ['4', '8'].map(n => side('Skaters', ['G', 'GP'], [n, '10']))
  assert.deepEqual(playerComparison(wings, true)[0].values, [.4, .8])
})

test('appearance charts preserve real zeros, interior gaps and unequal game counts', () => {
  const logs = [[{ stats: { H: 1, HR: 0 } }, { stats: { H: null } }, { stats: { H: 2 } }], [{ stats: { H: 0 } }]]
  assert.deepEqual(matchingLogs(logs), ['H'])
  assert.deepEqual(appearanceRows(logs, 'H'), [[1, 0], [null, null], [2, null]])
})

const teamFeed = (games, yards, completion) => ({
  splits: { categories: [{ displayName: 'Passing', stats: [
    { name: 'teamGamesPlayed', displayValue: games },
    { name: 'passingYards', displayValue: yards },
    { name: 'completionPct', displayValue: completion },
  ] }] },
})

test('full-season team feeds average counts using their own sample size, never a rate', () => {
  const data = [teamFeed(5, '1,250', '65.3%'), teamFeed(4, '980', '61.2')]
  const { games, metrics } = compareCategory('nfl', 'Passing', data, true)
  assert.deepEqual(games, [5, 4])
  assert.deepEqual(metrics[0].values, [250, 245])
  assert.deepEqual(metrics[1].values, [65.3, 61.2])
  assert.equal(metrics[1].format(65.3), '65.3%')
  assert.deepEqual(compareCategory('nfl', 'Passing', data, false).metrics[0].values, [1250, 980])
  data[1] = teamFeed(0, 0, '—')
  assert.deepEqual(compareCategory('nfl', 'Passing', data, true).metrics, [])
})

test('team feeds with a different season or team reference are not compared', () => {
  const payload = { team: { $ref: '/seasons/2026/teams/3?lang=en' }, season: { $ref: '/seasons/2026' } }
  assert.equal(validTeamFeed(payload, { espnId: '3' }, 2026), true)
  assert.equal(validTeamFeed(payload, { espnId: '9' }, 2026), false)
  assert.equal(validTeamFeed(payload, { espnId: '3' }, 2025), false)
})
