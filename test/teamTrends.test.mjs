import test from 'node:test'
import assert from 'node:assert/strict'
import { teamByKey } from '../src/teams.js'
import { snapshotFor } from '../src/resultsSnapshot.js'
import { bearsEfficiency } from '../src/bearsData.js'
import { trendValues, trendFormat, showdownSeries, marginRecords, derivedCategories } from '../src/teamTrends.js'

const team = teamByKey('bears')
const games = snapshotFor(team, 2025)
const efficiency = bearsEfficiency(games)

test('rate windows pool attempts and keep games with no attempts unscored', () => {
  const sample = [[0, 0], [1, 1], [1, 9], [3, 3]].map(([made, attempts]) => {
    const team = { fourthDown: { made, attempts } }
    return { bears: team, opponents: team }
  })
  assert.deepEqual(trendValues(sample, 'fourthDown', 2).map(row => trendFormat('fourthDown', row[0])),
    ['—', '100.0%', '20.0%', '33.3%'])
  assert.equal(trendFormat('fourthDown', null), '—')
  const season = trendValues(efficiency.games, 'thirdDown', 0)
  assert.equal(trendFormat('thirdDown', season.at(-1)[0]), '42.7%')
  assert.equal(trendFormat('yardsPerPlay', trendValues(efficiency.games, 'yardsPerPlay', 0).at(-1)[0]), '5.70')
})

test('season comparison stops at the shorter schedule and sums margins in game order', () => {
  const first = { ourScore: 15, theirScore: 11, result: 'W' }
  const second = { ourScore: 20, theirScore: 26, result: 'L' }
  const seasons = [[first, second, first], [second, first]]
  assert.deepEqual(showdownSeries(seasons, 'wins'), [[1, 0], [1, 1]])
  assert.deepEqual(showdownSeries(seasons, 'margin'), [[4, -6], [-2, -2]])
})

test('football metrics match regular-season box scores and omit unmatched statistics', () => {
  assert.deepEqual(marginRecords(team, games).map(split => split.record), ['6–2', '5–4', '7–4', '4–2'])
  const groups = derivedCategories(team, games, efficiency)
  assert.equal(groups[1].stats.find(stat => stat.key === 'Red zone TD rate').value, '58.2%')
  assert.equal(groups[2].stats.find(stat => stat.key === 'Turnover margin').value, '-22')
  assert.deepEqual(derivedCategories(team, games, null).map(group => group.name), ['Scoring profile'])
})
