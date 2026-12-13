import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutThrows, zoneTotals } from '../src/passingStats.js'
import passing from '../src/passing.json' with { type: 'json' }
import results from '../src/resultsSnapshot.json' with { type: 'json' }
import { snapshotFor } from '../src/resultsSnapshot.js'
import { teamByKey } from '../src/teams.js'

const rows = Object.values(passing.seasons).flat()

test('each Bears final has tracked passing data, keyed by both game and passer', () => {
  assert.ok(Number.isFinite(Date.parse(passing.asOf)))
  assert.equal(new URL(passing.source).hostname, 'github.com')
  assert.deepEqual(Object.keys(passing.seasons), Object.keys(results.seasons.bears))
  for (const [season, weeks] of Object.entries(passing.seasons)) {
    const games = snapshotFor(teamByKey('bears'), season)
    assert.deepEqual(new Set(weeks.map(w => w.id)), new Set(games.map(g => g.id)))
    // Two passers can qualify in one game. Both must survive the join.
    assert.equal(new Set(weeks.map(w => w.id + ':' + w.name)).size, weeks.length)
    for (const [i, week] of weeks.entries()) {
      assert.equal(week.week, games.find(g => g.id === week.id).week)
      assert.ok(i === 0 || weeks[i - 1].week > week.week ||
        (weeks[i - 1].week === week.week && weeks[i - 1].attempts >= week.attempts))
    }
  }
})

test('weekly tracking numbers use seconds, percentages and percentage-point CPOE', () => {
  assert.ok(rows.length)
  for (const row of rows) {
    assert.ok(row.name.trim().length)
    assert.match(row.jersey, /^\d{1,2}$/)
    for (const key of ['time', 'depth', 'cpoe', 'expected', 'tight', 'distance']) {
      assert.ok(Number.isFinite(row[key]), row.id + ' ' + key)
    }
    assert.ok(row.time > 0 && row.distance >= 0)
    assert.ok(row.expected >= 0 && row.expected <= 100)
    assert.ok(row.tight >= 0 && row.tight <= 100)
    for (const key of ['completions', 'attempts', 'touchdowns', 'picks', 'yards']) {
      assert.ok(Number.isInteger(row[key]), row.id + ' ' + key)
    }
    assert.ok(row.attempts > 0 && row.completions + row.picks <= row.attempts)
    // The two tracking percentages were independently rounded to three decimals.
    const completionPct = 100 * row.completions / row.attempts
    assert.ok(Math.abs(completionPct - row.expected - row.cpoe) < .002)
  }
})

test('pass maps preserve chronological plays and reconcile with weekly passer totals', () => {
  for (const row of rows) {
    // Uncharted attempts, including clock spikes, still count in weekly stats.
    assert.ok(row.throws.length > 0 && row.throws.length <= row.attempts)
    let lastPeriod = 0
    let lastClock = ''
    for (const attempt of row.throws) {
      assert.equal(attempt.length, 8)
      const [side, airYards, result, receiver, period, clock, yards, epa] = attempt
      assert.ok(['l', 'm', 'r'].includes(side))
      assert.ok(['C', 'I', 'TD', 'INT'].includes(result))
      assert.equal(typeof receiver, 'string')
      assert.ok(Number.isInteger(airYards) && Number.isInteger(yards))
      assert.ok(Number.isFinite(epa))
      assert.ok(Number.isInteger(period) && period >= 1 && period <= 5)
      assert.match(clock, /^(?:[01]\d):[0-5]\d$/)
      assert.ok(clock <= '15:00')
      assert.ok(period > lastPeriod || (period === lastPeriod && clock <= lastClock))
      lastPeriod = period
      lastClock = clock
    }
    const count = result => row.throws.filter(t => t[2] === result).length
    assert.equal(count('C') + count('TD'), row.completions)
    assert.equal(count('TD'), row.touchdowns)
    assert.equal(count('INT'), row.picks)
    assert.equal(row.throws.reduce((sum, t) => sum + t[6], 0), row.yards)
  }
})

test('chart marks stay in the recorded lane at the exact throw depth', () => {
  for (const { throws } of rows) {
    const { marks, lines } = layoutThrows(throws)
    assert.equal(marks.length, throws.length)
    const points = new Set()
    marks.forEach(({ x, y }, i) => {
      const [lane, depth] = throws[i]
      assert.equal('lmr'[Math.floor(x * 3 / 100)], lane)
      assert.ok(y >= 0 && y <= 100)
      assert.equal(Math.round(lines[0] - (lines[0] - lines.at(-1)) * y / 100), depth)
      points.add(x + ',' + y)
    })
    assert.equal(points.size, marks.length)
  }
})

test('zone boundaries include 0, 10 and 20 yards and preserve total expected points', () => {
  const example = [-1, 0, 9, 10, 19, 20].map(depth => ['l', depth, 'C', '', 1, '00:10', 0, 1.1])
  const cells = zoneTotals(example)
  assert.deepEqual(cells.filter(z => z.side === 'l').map(z => z.attempts), [1, 2, 2, 1])
  assert.ok(cells.filter(z => z.side !== 'l').every(z => z.epa === null))
  for (const { throws, completions } of rows) {
    const totals = zoneTotals(throws)
    assert.equal(totals.reduce((sum, z) => sum + z.caught, 0), completions)
    assert.equal(totals.reduce((sum, z) => sum + z.attempts, 0), throws.length)
    const expected = throws.reduce((sum, t) => sum + t[7], 0)
    assert.ok(Math.abs(totals.reduce((sum, z) => sum + z.attempts * z.epa, 0) - expected) < .001)
  }
})
