// Run after snapshot-results.mjs. Fetch summaries here so the dashboard
// does not need a separate HTTP request for every game in the season.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { snapshotFor } from '../src/resultsSnapshot.js'
import results from '../src/resultsSnapshot.json' with { type: 'json' }
import { teamByKey } from '../src/teams.js'

const bears = teamByKey('bears')
const source = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event='
const schedule = Object.keys(results.seasons.bears).flatMap(year => snapshotFor(bears, year))

function count(value) {
  assert.match(value, /^\d+$/)
  return Number(value)
}

function pair(value) {
  assert.match(value, /^\d+[-/]\d+$/)
  return value.split(/[-/]/).map(Number)
}

function extract(data, teamId, score) {
  const team = data.boxscore.teams.find(t => t.team.id === teamId)
  const line = data.header.competitions[0].competitors.find(t => t.team.id === teamId)
  const fields = Object.fromEntries(team.statistics.map(stat => [stat.name, stat.displayValue]))
  const quarters = line.linescores.map(period => count(period.displayValue))
  assert.equal(line.score, score)
  assert.ok(quarters.length === 4 || quarters.length === 5)
  assert.equal(quarters.reduce((sum, points) => sum + points), count(score))

  const side = {
    thirdDown: pair(fields.thirdDownEff),
    fourthDown: pair(fields.fourthDownEff),
    redZone: pair(fields.redZoneAttempts),
    firstDowns: count(fields.firstDowns),
    plays: count(fields.totalOffensivePlays),
    yards: count(fields.totalYards),
    passingYards: count(fields.netPassingYards),
    rushingYards: count(fields.rushingYards),
    rushingAttempts: count(fields.rushingAttempts),
    sacksAllowed: pair(fields.sacksYardsLost)[0],
    giveaways: count(fields.turnovers),
    quarters,
  }
  for (const [made, attempts] of [side.thirdDown, side.fourthDown, side.redZone]) assert.ok(made <= attempts)
  assert.ok(side.plays > 0)
  assert.equal(side.plays, side.rushingAttempts + pair(fields.completionAttempts)[1] + side.sacksAllowed)
  assert.equal(side.yards, side.passingYards + side.rushingYards)
  assert.equal(side.giveaways, count(fields.interceptions) + count(fields.fumblesLost))
  return side
}

async function fetchSummary(game) {
  const response = await fetch(source + game.id, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error('ESPN HTTP ' + response.status + ' for ' + game.id)
  const data = await response.json()
  assert.equal(data.header.id, game.id)
  assert.equal(data.header.season.year, game.season)
  assert.equal(data.header.season.type, 2)
  assert.equal(data.header.competitions[0].status.type.completed, true)
  const chicago = extract(data, bears.espnId, game.ourScore)
  const opponents = extract(data, game.opponent.id, game.theirScore)
  assert.equal(chicago.quarters.length, opponents.quarters.length)
  return [game.id, { season: game.season, opponentId: game.opponent.id, bears: chicago, opponents }]
}

const entries = []
for (let i = 0; i < schedule.length; i += 3) {
  entries.push(...await Promise.all(schedule.slice(i, i + 3).map(fetchSummary)))
}
const snapshot = { asOf: new Date().toISOString(), source, games: Object.fromEntries(entries) }
assert.ok(schedule.length && Object.keys(snapshot.games).length === schedule.length)
await writeFile(new URL('../src/bearsSnapshot.json', import.meta.url), JSON.stringify(snapshot) + '\n')
console.log('Verified and saved', entries.length, 'Bears regular-season game summaries.')
