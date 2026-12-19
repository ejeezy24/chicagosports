import test from 'node:test'
import assert from 'node:assert/strict'
import { impliedShare, isUpcoming, pregameOdds } from '../src/odds.js'

const team = { espnId: '3' }
const game = { id: '10', home: false, opponent: { id: '2' }, date: '2199-10-10T20:00:00Z', state: 'pre' }
const market = {
  provider: { name: 'Example' },
  awayTeamOdds: { teamId: 3, moneyLine: 145 },
  homeTeamOdds: { teamId: 2, moneyLine: -172 },
  pointSpread: {
    home: { close: { line: '-3', odds: '-115' }, open: { line: '-3.5', odds: '-110' } },
    away: { close: { line: '+3', odds: '-104' }, open: { line: '+3.5', odds: '-110' } },
  },
  moneyline: { home: { close: { odds: '-170' } }, away: { close: { odds: '+150' } } },
  total: { over: { close: { line: 'o56.5', odds: '-113' } }, under: { close: { line: 'u56.5', odds: '-106' } } },
}
const summary = (book = market, state = 'pre') => ({
  header: { id: 10, competitions: [{ status: { type: { state } } }] },
  pickcenter: [book],
})

test('pregame odds exclude past, unknown, postponed and started games', () => {
  assert.equal(isUpcoming(game), true)
  for (const changes of [{ date: '2000-10-01' }, { timeTbd: true }, { completed: true }, { state: 'in' }, { detail: 'Postponed' }, { id: '' }]) {
    assert.equal(isUpcoming({ ...game, ...changes }), false)
  }
  assert.equal(pregameOdds(summary(market, 'in'), team, game), null)
})

test('odds require matching event and sides and at least one posted market', () => {
  assert.equal(pregameOdds(summary(), team, { ...game, id: '11' }), null)
  assert.equal(pregameOdds(summary(), team, { ...game, home: true }), null)
  assert.equal(pregameOdds(summary({ overUnder: 0, homeTeamOdds: { moneyLine: 'OFF' } }), team, game), null)
  assert.equal(pregameOdds({}, team, game), null)
})

test('structured prices take priority over legacy fields and never fill missing opening prices', () => {
  const odds = pregameOdds(summary(), team, game)
  assert.equal(odds.provider, 'Example')
  assert.deepEqual(odds.latest[0], { spread: 3, spreadPrice: -104, moneyline: 150, total: 56.5, totalPrice: -113 })
  assert.deepEqual(odds.latest[1], { spread: -3, spreadPrice: -115, moneyline: -170, total: 56.5, totalPrice: -106 })
  assert.equal(odds.opening[0].spread, 3.5)
  assert.equal(odds.opening[0].moneyline, null)
  assert.equal(impliedShare(odds.opening), null)
  assert.equal(impliedShare(odds.latest), 0.4 / (0.4 + 170 / 270))
})

test('legacy odds use the favorite flags and preserve incomplete markets', () => {
  const odds = pregameOdds(summary({
    spread: 1.5, awayTeamOdds: { favorite: true, moneyLine: -185 }, homeTeamOdds: { favorite: false },
  }), team, game)
  assert.equal(odds.opening, null)
  assert.deepEqual(odds.latest.map(row => row.spread), [-1.5, 1.5])
  assert.equal(impliedShare(odds.latest), null)
})
