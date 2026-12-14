import { gunzipSync } from 'node:zlib'
import { writeFile } from 'node:fs/promises'
import { parseCsv } from '../src/players.js'
import results from '../src/resultsSnapshot.json' with { type: 'json' }

const source = 'https://github.com/nflverse/nflverse-data/releases/download/nextgen_stats/'
const fields = {
  Passing: ['completion_percentage', 'expected_completion_percentage', 'avg_time_to_throw', 'avg_intended_air_yards', 'aggressiveness'],
  Rushing: ['rush_yards', 'expected_rush_yards', 'avg_time_to_los', 'rush_yards_over_expected_per_att', 'percent_attempts_gte_eight_defenders'],
  Receiving: ['avg_yac', 'avg_expected_yac', 'avg_separation', 'avg_cushion', 'avg_intended_air_yards'],
}
const seasons = Object.fromEntries(Object.keys(results.seasons.bears).map(s => [s, {}]))
for (const [category, keys] of Object.entries(fields)) {
  const response = await fetch(source + 'ngs_' + category.toLowerCase() + '.csv.gz')
  if (!response.ok) throw new Error('Could not load ' + category + ' ' + response.status)
  const csv = gunzipSync(new Uint8Array(await response.arrayBuffer())).toString()
  const rows = parseCsv(csv, r => r.team_abbr === 'CHI' && r.season_type === 'REG' && +r.week > 0 && seasons[r.season])
  for (const row of rows) {
    const stats = keys.map(key => row[key] && Number.isFinite(+row[key]) ? +(+row[key]).toFixed(3) : null)
    if (stats[0] == null || stats[1] == null || !row.player_gsis_id) continue
    const players = seasons[row.season][category] ??= {}
    const games = players[row.player_gsis_id] ??= {}
    games[row.week] = stats
  }
  console.log(category, rows.length, 'tracked performances')
}
await writeFile(new URL('../src/bearsTracking.json', import.meta.url), JSON.stringify({ source, fields, seasons }) + '\n')
