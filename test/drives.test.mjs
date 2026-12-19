import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bestDrive, decodePlays, driveSeries } from '../src/impact.js'

for (const year of [2025, 2026]) {
  test(year + ' drive replay uses each scrimmage snap once and keeps endpoints on the field', () => {
    const data = JSON.parse(readFileSync(new URL('../src/impact' + year + '.json', import.meta.url)))
    for (const game of Object.values(data.games)) {
      const plays = decodePlays(game.plays)
      const drives = driveSeries(plays, game.drives)
      assert.ok(drives.length > 0)
      assert.deepEqual(drives.flatMap(d => d.snaps), plays.filter(p => p.type))
      for (const drive of drives) {
        assert.ok(drive.result)
        for (const p of drive.snaps) {
          assert.equal(p.bears, drive.bears)
          assert.equal(plays[p.index], p)
          assert.ok(Number.isFinite(p.yards) && Number.isFinite(p.toGoal))
          assert.ok(p.toGoal - p.yards >= 0 && p.toGoal - p.yards <= 100)
        }
      }
    }
  })
}

test('drive totals use offensive EPA and retain the least negative drive when all drives lose value', () => {
  const snaps = [
    { type: 'P', epa: .5, yards: 12, drive: 1, bears: true },
    { type: 'R', epa: -.75, yards: -2, drive: 1, bears: true },
    { type: '', drive: 1, yards: 44, bears: true },
    { type: 'P', epa: -3, yards: 0, drive: 3, bears: true },
  ]
  const drives = driveSeries(snaps, { 1: 'Punt', 3: 'Turnover' })
  assert.equal(drives.length, 2)
  assert.deepEqual(bestDrive(drives), { id: 1, result: 'Punt', snaps: snaps.slice(0, 2), yards: 10, epa: -.25, successes: 1, bears: true })
  assert.equal(bestDrive([]), null)
  assert.deepEqual(driveSeries(snaps, undefined), [])
})
