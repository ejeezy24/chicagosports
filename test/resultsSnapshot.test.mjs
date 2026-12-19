import test from 'node:test'
import assert from 'node:assert/strict'
import { snapshotDate, snapshotFor, snapshotMeta } from '../src/resultsSnapshot.js'
import { currentSeasonFor } from '../src/seasons.js'
import { TEAMS } from '../src/teams.js'

test('dashboard snapshots expose unified coverage metadata', () => {
  assert.equal(snapshotMeta?.schemaVersion, 1)
  assert.equal(snapshotMeta?.capturedAt, snapshotDate)
  assert.ok(Array.isArray(snapshotMeta?.sourceUrls) && snapshotMeta.sourceUrls.length >= TEAMS.length * 2)
  assert.ok(Array.isArray(snapshotMeta?.coverage) && snapshotMeta.coverage.length >= TEAMS.length * 2)
})

test('dashboard snapshots contain chronological, unique finals for the selected team and year', () => {
  const captured = new Date(snapshotDate)
  for (const team of TEAMS) {
    const current = currentSeasonFor(team, captured)
    assert.deepEqual(snapshotFor(team, current - 2), [])
    assert.ok(snapshotFor(team, current - 1).length)
    for (const season of [current - 1, current]) {
      const games = snapshotFor(team, season)
      assert.equal(new Set(games.map((game) => game.id)).size, games.length)
      let previous = 0
      for (const game of games) {
        assert.equal(game.season, season)
        assert.equal(game.usId, team.espnId)
        assert.ok(game.opponent.abbr)
        assert.equal(game.completed, true)
        assert.equal(game.state, 'post')
        const date = Date.parse(game.date)
        assert.ok(previous <= date && date <= captured.getTime())
        previous = date
        const margin = Number(game.ourScore) - Number(game.theirScore)
        assert.equal(game.result, margin > 0 ? 'W' : margin < 0 ? 'L' : 'T')
      }
    }
  }
})
