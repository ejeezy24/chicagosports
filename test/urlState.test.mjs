import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveState, toSearch, gameLink } from '../src/urlState.js'
import { gameDestinationHref, scoreboardDestination } from '../src/gameDay.js'
import { canonicalState } from '../src/meta.js'
import { teamByKey } from '../src/teams.js'

const NOW = new Date('2026-09-17T23:30:00Z')

test('fresh bare visit opens Chicago Tonight while returning and explicit club intents open Overview', () => {
  const fresh = resolveState('', null, NOW)
  assert.equal(fresh.tab, 'tonight')
  assert.equal(fresh.range, 'today')
  assert.equal(toSearch(fresh), '?tab=tonight')

  const invalidStored = resolveState('', 'not-a-club', NOW)
  assert.equal(invalidStored.tab, 'tonight')

  const returning = resolveState('', 'cubs', NOW)
  assert.equal(returning.tab, 'overview')
  assert.equal(returning.teamKey, 'cubs')

  const seasonOnly = resolveState('?season=2016', null, NOW)
  assert.equal(seasonOnly.tab, 'overview')
  assert.equal(seasonOnly.season, 2016)
  assert.equal(seasonOnly.includeOlder, false)

  const gameOnly = resolveState('?game=401234567', null, NOW)
  assert.equal(gameOnly.tab, 'schedule')
  assert.equal(gameOnly.gameId, '401234567')

  const overviewWithStrayGame = resolveState('?team=cubs&tab=overview&game=401234567', null, NOW)
  assert.equal(overviewWithStrayGame.tab, 'overview')
  assert.equal(overviewWithStrayGame.gameId, null)
})

test('city tabs emit city-only URLs and Tonight range round-trips cleanly', () => {
  const weekend = resolveState('?team=cubs&season=2016&tab=tonight&range=weekend&utm_source=test', null, NOW)
  assert.equal(weekend.tab, 'tonight')
  assert.equal(weekend.range, 'weekend')
  assert.equal(toSearch(weekend, '?team=cubs&season=2016&tab=tonight&range=weekend&utm_source=test'), '?tab=tonight&range=weekend&utm_source=test')

  const stadiums = resolveState('?team=bulls&season=1996&tab=stadiums', null, NOW)
  assert.equal(toSearch(stadiums), '?tab=stadiums')

  const meta = canonicalState({ team: teamByKey('bears'), season: 2026, tab: 'tonight', range: 'weekend' }, 'https://chicagosports.vercel.app')
  assert.equal(meta.url, 'https://chicagosports.vercel.app/?tab=tonight&range=weekend')
  assert.match(meta.title, /Chicago Tonight/)
})

test('gameLink and gameDestinationHref always build canonical schedule game URLs', () => {
  assert.equal(
    gameLink('https://chicagosports.vercel.app/?team=cubs&season=2026&tab=overview', '401234567'),
    'https://chicagosports.vercel.app/?team=cubs&season=2026&tab=schedule&game=401234567',
  )
  assert.equal(
    gameLink('https://chicagosports.vercel.app/?team=cubs&season=2026&tab=schedule&type=3', '401234567'),
    'https://chicagosports.vercel.app/?team=cubs&season=2026&tab=schedule&type=3&game=401234567',
  )
  assert.equal(gameLink('https://chicagosports.vercel.app/?team=cubs&season=2026&tab=schedule', '<bad>'), null)

  assert.equal(scoreboardDestination({ teamKey: 'cubs', eventId: '', eventSeason: 2026, seasonType: 2 }, NOW), null)
  assert.equal(
    gameDestinationHref({ teamKey: 'bears', eventId: '401772613', eventSeason: 2025, seasonType: 3 }, 'https://chicagosports.vercel.app', NOW),
    'https://chicagosports.vercel.app/?team=bears&season=2025&tab=schedule&type=3&game=401772613',
  )
})
