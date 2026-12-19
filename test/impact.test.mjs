import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchImpact, decodePlays, impactStats } from '../src/impact.js'
import { snapshotFor } from '../src/resultsSnapshot.js'
import { teamByKey } from '../src/teams.js'

for (const year of [2025, 2026]) {
  test(year + ' Bears plays match exact finals and have valid probabilities and play data', () => {
    const archive = JSON.parse(readFileSync(new URL('../src/impact' + year + '.json', import.meta.url)))
    const games = snapshotFor(teamByKey('bears'), year).filter(g => archive.games[g.week])
    assert.ok(games.length >= 12)
    assert.deepEqual(matchImpact(games, archive), games)
    for (const changes of [{ completed: false }, { date: '2019-09-01' }, { opponent: { abbr: 'BUF' } }, { ourScore: 101 }]) {
      assert.deepEqual(matchImpact([{ ...games[0], ...changes }], archive), [])
    }
    for (const game of Object.values(archive.games)) {
      const plays = decodePlays(game.plays)
      assert.ok(plays.length > 60)
      for (const play of plays) {
        assert.ok([play.before, play.after].every(n => Number.isFinite(n) && n >= 0 && n <= 1))
        assert.ok(!play.type || Number.isFinite(play.epa))
      }
    }
  })
}

test('efficiency filters snaps by offense and down and skips missing pass estimates', () => {
  const run = { type: 'R', bears: true, down: 1, epa: 1, over: null, yards: 10, toGoal: 20 }
  const pass = { type: 'P', bears: true, down: 3, epa: -2, over: .25, yards: 19, toGoal: 45 }
  const plays = [run, pass, { ...pass, bears: false }, { ...run, type: '' }]
  assert.deepEqual(impactStats(plays, true, 'All downs'), { count: 2, epa: -.5, success: .5, explosive: .5, proe: .25 })
  assert.equal(impactStats(plays, true, 'Red zone').proe, null)
  assert.equal(impactStats(plays, true, 'Early downs').epa, 1)
  assert.equal(impactStats(plays, true, '3rd & 4th').count, 1)
  assert.equal(impactStats(plays, false, 'Red zone').success, null)
})
