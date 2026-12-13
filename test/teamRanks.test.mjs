import assert from 'node:assert/strict'
import test from 'node:test'
import { teamRanks } from '../src/teamRanks.js'

const team = { espnId: '1', league: 'nfl' }
const row = (id, stats) => ({
  team: { id },
  stats: Object.entries(stats).map(([name, value]) => ({ name, displayValue: String(value) })),
})
const group = (name, entries) => ({ name, standings: { season: 2026, seasonType: 2, entries } })
const sample = () => ({
  season: { year: 2026 },
  children: [
    group('NFC', [
      row('1', { wins: 2, losses: 1, ties: 1, pointsFor: 100, pointsAgainst: 96, 'vs. Div.': '1-0-1' }),
      row('2', { wins: 2, losses: 2, pointsFor: 80, pointsAgainst: 80, 'vs. Div.': '1-1' }),
    ]),
    group('AFC', [
      row('3', { wins: 2, losses: 1, pointsFor: 75, pointsAgainst: 80, 'vs. Div.': '2-1' }),
      row('4', { wins: 3, losses: 1, pointsFor: 120, pointsAgainst: 88, 'vs. Div.': '2-0' }),
    ]),
  ],
})

test('league ranks use per-game numbers, ties, and lower-is-better defense', () => {
  const { metrics, count } = teamRanks(sample(), team, 2026)
  assert.equal(count, 4)
  assert.deepEqual(metrics.map(m => m.value), [25, 24, 1, 0.75])
  assert.deepEqual(metrics.map(m => m.rank), [2, 3, 2, 2])
  assert.equal(metrics[0].tied, true)
  assert.equal(metrics[1].median, 23)
  const local = teamRanks(sample(), team, 2026, true)
  assert.equal(local.count, 2)
  assert.equal(local.metrics[0].rank, 1)
  assert.equal(local.metrics[0].tied, false)
  assert.equal(local.metrics[0].median, 22.5)
})

test('rejects mismatched years, duplicate teams and missing conferences', () => {
  const data = sample()
  assert.equal(teamRanks(data, team, 2025), null)
  data.children[1].standings.entries[0].team.id = '1'
  assert.equal(teamRanks(data, team, 2026), null)
  data.children.pop()
  assert.equal(teamRanks(data, team, 2026), null)
})

test('omits comparisons with incomplete data and counts NHL overtime losses as losses', () => {
  const data = sample()
  data.children[0].standings.entries[0] = row('1', { wins: 2, losses: 1, pointsFor: 75, 'vs. Div.': '1-0-1, 0 PTS' })
  assert.deepEqual(teamRanks(data, team, 2026).metrics.map(m => m.key), ['offense', 'division'])
  for (const group of data.children) {
    for (const entry of group.standings.entries) entry.stats.push({ name: 'gamesPlayed', displayValue: '4' })
  }
  const hockey = teamRanks(data, { ...team, league: 'nhl' }, 2026)
  assert.equal(hockey.metrics[1].value, 0.5)
})
