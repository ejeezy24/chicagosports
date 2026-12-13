// Refresh with `node scripts/snapshot-results.mjs`. Only regular-season finals
// are saved: archived games never carry a stale start time or in-game score.
import { writeFile } from 'node:fs/promises'
import { scheduleEvents } from '../src/espn.js'
import { currentSeasonFor } from '../src/seasons.js'
import { TEAMS } from '../src/teams.js'

const now = new Date()
const snapshot = { asOf: now.toISOString(), opponents: [], venues: [], seasons: {} }

// Repeated opponent and venue information accounts for most of the feed.
function dictionary(entries) {
  const indices = new Map()
  return (value) => {
    const key = JSON.stringify(value)
    if (!indices.has(key)) indices.set(key, entries.push(value) - 1)
    return indices.get(key)
  }
}
const opponentIndex = dictionary(snapshot.opponents)
const venueIndex = dictionary(snapshot.venues)

async function fetchFinals(team, year) {
  const source = `https://site.api.espn.com/apis/site/v2/sports/${team.sport}/${team.league}/teams/${team.espnId}/schedule?season=${year}&seasontype=2`
  const response = await fetch(source, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error(`${response.status} from ${source}`)
  const games = scheduleEvents(await response.json(), team.espnId)
  const finals = games.filter((game) => game.completed)
  const ids = new Set()
  if (!games.length || (!finals.length && year < currentSeasonFor(team, now))) {
    throw new Error(`No results from ${source}`)
  }
  const rows = finals.map((game) => {
    const { id, season, usId, date, opponent, home, ourScore, theirScore, result, venue, venueCity } = game
    // Top-level season.year can refer to the current year even for archive
    // requests. Validate the season on each actual event.
    if (!id || ids.has(id) || season !== year || usId !== team.espnId || !opponent.id ||
        !(Date.parse(date) <= now.getTime()) || !result || !/^\d+$/.test(ourScore) || !/^\d+$/.test(theirScore)) {
      throw new Error(`Invalid or duplicate final ${id} from ${source}`)
    }
    ids.add(id)
    const rival = opponentIndex(opponent)
    const place = venueIndex([venue, venueCity])
    const extra = {}
    if (game.detail !== 'Final') extra.detail = game.detail
    if (game.neutral) extra.neutral = true
    if (game.week) extra.week = game.week
    return [id, date, rival, home, ourScore, theirScore, result, place, ...(Object.keys(extra).length ? [extra] : [])]
  })
  console.log(team.key, year, rows.length, 'finals')
  return { source, rows }
}

for (const team of TEAMS) {
  const season = currentSeasonFor(team, now)
  snapshot.seasons[team.key] = {
    [season - 1]: await fetchFinals(team, season - 1),
    [season]: await fetchFinals(team, season),
  }
}

await writeFile(new URL('../src/resultsSnapshot.json', import.meta.url), JSON.stringify(snapshot) + '\n')
