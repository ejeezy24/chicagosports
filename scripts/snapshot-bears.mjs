// Run after snapshot-results.mjs. Fetch summaries here so the dashboard
// does not need a separate HTTP request for every game in the season.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { extractBearsSummary } from '../src/bearsData.js'
import { snapshotFor } from '../src/resultsSnapshot.js'
import results from '../src/resultsSnapshot.json' with { type: 'json' }
import { teamByKey } from '../src/teams.js'

const bears = teamByKey('bears')
const source = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event='
const schedule = Object.keys(results.seasons.bears).flatMap(year => snapshotFor(bears, year))

async function fetchSummary(game) {
  const response = await fetch(source + game.id, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error('ESPN HTTP ' + response.status + ' for ' + game.id)
  const data = await response.json()
  const extracted = extractBearsSummary(data, game, bears.espnId)
  assert.ok(extracted, 'Invalid or incomplete Bears summary for ' + game.id)
  return [game.id, extracted]
}

const entries = []
for (let i = 0; i < schedule.length; i += 3) {
  entries.push(...await Promise.all(schedule.slice(i, i + 3).map(fetchSummary)))
}
const snapshot = { asOf: new Date().toISOString(), source, games: Object.fromEntries(entries) }
assert.ok(schedule.length && Object.keys(snapshot.games).length === schedule.length)
await writeFile(new URL('../src/bearsSnapshot.json', import.meta.url), JSON.stringify(snapshot) + '\n')
console.log('Verified and saved', entries.length, 'Bears regular-season game summaries.')
