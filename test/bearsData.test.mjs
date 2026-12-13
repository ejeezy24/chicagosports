import assert from 'node:assert/strict'
import test from 'node:test'
import { bearsEfficiency } from '../src/bearsData.js'
import { snapshotFor } from '../src/resultsSnapshot.js'
import results from '../src/resultsSnapshot.json' with { type: 'json' }
import { teamByKey } from '../src/teams.js'

const seasons = Object.keys(results.seasons.bears).map(year => snapshotFor(teamByKey('bears'), year))
const sum = values => values.reduce((total, value) => total + value, 0)

test('all archived Bears box scores reconcile to the schedule, including overtime', () => {
  for (const season of seasons) {
    if (!season.length) continue
    const { played, bears, opponents, games } = bearsEfficiency(season)
    assert.equal(played, season.length)
    assert.equal(bears.yards, bears.passingYards + bears.rushingYards)
    assert.equal(bears.sacks, opponents.sacksAllowed)
    assert.equal(bears.giveaways, opponents.takeaways)
    assert.equal(bears.turnoverMargin, -opponents.turnoverMargin || 0)
    assert.equal(bears.yardsPerPlay, sum(games.map(row => row.bears.yards)) / sum(games.map(row => row.bears.plays)))
    for (const row of games) {
      assert.equal(sum(row.bears.quarters), Number(row.game.ourScore))
      assert.equal(sum(row.opponents.quarters), Number(row.game.theirScore))
    }
    for (const key of ['thirdDown', 'fourthDown', 'redZone']) {
      assert.equal(bears[key].made, sum(games.map(row => row.bears[key].made)))
      assert.equal(bears[key].attempts, sum(games.map(row => row.bears[key].attempts)))
    }
  }
})

test('unknown, live, mismatched and duplicate game IDs do not affect the sample', () => {
  const first = seasons.flat()[0]
  const invalid = [
    { ...first, completed: false }, { ...first, state: 'in' }, { ...first, id: 'unknown' },
    { ...first, season: 1985 }, { ...first, opponent: { id: 'other' } }, { ...first, theirScore: '999' },
  ]
  assert.equal(bearsEfficiency(invalid), null)
  assert.equal(bearsEfficiency([...invalid, first, first]).played, 1)
})
