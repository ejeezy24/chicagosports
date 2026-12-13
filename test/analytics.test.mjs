import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeSeason, closeGameMargin, scoringGroups } from '../src/analytics.js'
import { teamByKey } from '../src/teams.js'

const cubs = teamByKey('cubs')
const hawks = teamByKey('blackhawks')

function final(id, us = 3, them = 2, overrides = {}) {
  return {
    id, season: 2026, date: '2026-04-01T18:05Z', completed: true, state: 'post',
    result: us > them ? 'W' : us < them ? 'L' : 'T',
    home: true, neutral: false, ourScore: String(us), theirScore: String(them), ...overrides,
  }
}

test('only count the first valid final per ID and skip cancelled, live and incomplete rows', () => {
  const invalid = [
    null, final(null), final('  '),
    ...[null, undefined, '', ' ', NaN, Infinity, 'N/A', false, -1, 0.5].map((ourScore, i) => final(i, 3, 2, { ourScore })),
    ...[{ completed: false }, { state: 'in' }, { state: 'pre' }, { seasonType: 3 },
      { detail: 'Suspended' }, { result: undefined }, { result: '?' }, { theirScore: '' }]
      .map((overrides, i) => final(i, 3, 2, overrides)),
  ]
  assert.equal(analyzeSeason(cubs, invalid), null)
  assert.deepEqual(scoringGroups(invalid, 'month'), [])
  const game = Object.freeze(final('1', 1, 0, { theirScore: 0 }))
  const schedule = Object.freeze([...invalid, game, final(1), final(' 1 ')])
  assert.deepEqual(analyzeSeason(cubs, schedule).games, [game])
  assert.deepEqual(scoringGroups(schedule, 'venue'), [{ label: 'Home', played: 1, scored: 1, allowed: 0 }])
})

test('reject wrong-year events without discarding untagged archive scores or same-ID corrections', () => {
  const bulls = teamByKey('bulls')
  const nextYear = final(1, 86, 98, { season: 1994 })
  const matching = final(1, 100, 90, { season: '1993' })
  const untagged = final(2, 93, 98, { season: null })
  assert.equal(analyzeSeason(bulls, [nextYear], 1993), null)
  const stats = analyzeSeason(bulls, [nextYear, matching, untagged], 1993)
  assert.deepEqual(stats.games, [matching, untagged])
  assert.equal(stats.record, '1–1')
  assert.equal(analyzeSeason(hawks, [final(3, 1, 2, { season: null, detail: 'Final/OT' })], 1999).record, '0–1')
})

test('running totals and Pythagorean expectation handle ties, shutouts and zero scoring', () => {
  const games = [final('a', 0, 0), final('b', 2, 0), final('c', 1, 5), final('d', 0, 1)]
  const s = analyzeSeason(cubs, games)
  assert.deepEqual([s.record, s.wins, s.losses, s.ties, s.streak, s.winPct], ['1–2–1', 1, 2, 1, 'L2', 0.375])
  assert.deepEqual([s.played, s.scored, s.allowed, s.differential], [4, 3, 6, -3])
  assert.deepEqual(s.series.map((row) => row.game), games)
  assert.deepEqual(s.series.map((row) => row.played), [1, 2, 3, 4])
  assert.deepEqual(s.series.map((row) => row.net), [0, 1, 0, -1])
  assert.deepEqual(s.series.map((row) => row.differential), [0, 2, -2, -3])
  assert.deepEqual(s.series.map((row) => row.winPct), [0.5, 0.75, 0.5, 0.375])
  assert.deepEqual(s.series.slice(0, 2).map((row) => row.expectedWins), [0.5, 2])
  const expected = 4 / (1 + 2 ** 1.83)
  assert.ok(Math.abs(s.expectedWins - expected) < 1e-12)
  assert.equal(s.series.at(-1).expectedNet, 2 * s.expectedWins - 4)
})

test('NHL records split overtime and shootout losses without inflating win percentage', () => {
  const games = [
    final(1), final(2, 1, 2), final(3, 2, 3, { detail: 'Final/OT' }),
    final(4, 4, 5, { detail: 'Final/SO', home: false }),
  ]
  const s = analyzeSeason(hawks, games)
  assert.equal(s.record, '1–1–2')
  assert.equal(s.lastTenRecord, s.record)
  assert.equal(s.splits[0].record, '1–1–1')
  assert.equal(s.losses, 3)
  assert.equal(s.winPct, 0.25)
  assert.equal(s.series.at(-1).net, -2)
  assert.equal(analyzeSeason(hawks, [final(1, 0, 1, { season: 1999, detail: 'Final/OT' })]).record, '0–1')
  assert.equal(analyzeSeason(hawks, [final(1, 2, 2, { season: 2002 }), final(2, 0, 1, { season: 2002, detail: 'Final/OT' })]).record, '0–0–1–1')
})

test('venue splits exclude neutral games, retain exact averages and omit missing neutral sites', () => {
  const games = [final(1, 1, 3, { home: false }), final(2, 5, 1), final(3, 2, 1), final(4, 3, 2)]
  const s = analyzeSeason(cubs, games)
  assert.deepEqual(s.splits.map((split) => split.label), ['Home', 'Away', 'Close games', 'Last 10'])
  assert.deepEqual(s.splits[0], { label: 'Home', played: 3, record: '3–0', winPct: 1, differential: 6 })
  const combined = [...games, final(5, 0, 9, { neutral: true })]
  assert.equal(analyzeSeason(cubs, combined).splits[2].record, '0–1')
  assert.deepEqual(scoringGroups(combined, 'venue'), [
    { label: 'Home', played: 3, scored: 10 / 3, allowed: 4 / 3 },
    { label: 'Away', played: 1, scored: 1, allowed: 3 },
    { label: 'Neutral', played: 1, scored: 0, allowed: 9 },
  ])
})

test('the exponent and inclusive close-game margin depend on the league', () => {
  for (const [key, exponent, margin] of [['cubs', 1.83, 1], ['whitesox', 1.83, 1],
    ['bulls', 14, 5], ['bears', 2.37, 8], ['blackhawks', 2, 1]]) {
    const s = analyzeSeason(teamByKey(key), [final(1, margin, 0), final(2, 0, margin + 1)])
    assert.equal(s.exponent, exponent)
    assert.equal(closeGameMargin(teamByKey(key)), margin)
    const close = s.splits.find((split) => split.label === 'Close games')
    assert.equal(close.played, 1)
    assert.equal(close.differential, margin)
  }
})

test('use Chicago dates at month boundaries, preserving doubleheaders and the last ten games', () => {
  const games = Array.from({ length: 11 }, (_, i) => final(i, i, 0, { date: i < 2 ? '2026-04-01T01:00Z' : '2026-04-01T18:00Z' }))
  assert.equal(analyzeSeason(cubs, games).lastTenRecord, '10–0')
  assert.deepEqual(scoringGroups(games, 'month'), [
    { label: 'Mar', scored: 0.5, allowed: 0, played: 2 },
    { label: 'Apr', scored: 6, allowed: 0, played: 9 },
  ])
  const recent = scoringGroups(games, 'recent')
  assert.equal(recent.length, 10)
  assert.deepEqual(recent[0], { label: '3/31', scored: 1, allowed: 0, played: 1 })
  assert.deepEqual(recent.at(-1), { label: '4/1', scored: 10, allowed: 0, played: 1 })
})
