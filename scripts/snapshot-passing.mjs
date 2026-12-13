// Build small weekly passing files from the nflverse releases. The original
// league-wide play files are never sent to the browser.
import { gunzipSync } from 'node:zlib'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { parseCsv } from '../src/players.js'
import { snapshotFor } from '../src/resultsSnapshot.js'
import { teamByKey } from '../src/teams.js'
import results from '../src/resultsSnapshot.json' with { type: 'json' }

const source = 'https://github.com/nflverse/nflverse-data/releases/download/'
async function rows(file, keep) {
  const response = await fetch(source + file + '.csv.gz', { signal: AbortSignal.timeout(60000) })
  if (!response.ok) throw new Error(file + ' returned ' + response.status)
  const csv = gunzipSync(new Uint8Array(await response.arrayBuffer())).toString()
  return parseCsv(csv, keep)
}

const number = v => v && Number.isFinite(+v) ? +(+v).toFixed(3) : null
const tracking = await rows('nextgen_stats/ngs_passing', r => r.team_abbr === 'CHI' && r.season_type === 'REG')
const file = { asOf: new Date().toISOString(), source, seasons: {} }
for (const season of Object.keys(results.seasons.bears)) {
  const schedule = snapshotFor(teamByKey('bears'), season)
  const pbp = await rows('pbp/play_by_play_' + season, r =>
    r.posteam === 'CHI' && r.season_type === 'REG' && r.pass_attempt === '1' &&
    r.sack !== '1' && r.qb_spike !== '1' && r.two_point_attempt !== '1' &&
    r.play_type !== 'no_play' && number(r.air_yards) !== null &&
    ['left', 'middle', 'right'].includes(r.pass_location))
  const weeks = []
  for (const r of tracking.filter(r => r.season === season && Number(r.week) > 0)) {
    const game = schedule.find(g => g.week === +r.week)
    if (!game) continue
    const attempts = pbp.filter(p => +p.week === game.week && p.passer_player_id === r.player_gsis_id)
    if (!attempts.length) continue
    const throws = attempts.map(p => {
      assert.equal(({ WAS: 'WSH', LA: 'LAR' })[p.defteam] ?? p.defteam, game.opponent.abbr)
      const result = p.pass_touchdown === '1' ? 'TD' : p.interception === '1' ? 'INT' : p.complete_pass === '1' ? 'C' : 'I'
      return [p.pass_location[0], number(p.air_yards), result, p.receiver_player_name,
        +p.qtr, p.time, number(p.yards_gained), number(p.epa)]
    })
    weeks.push({
      id: game.id, week: game.week, name: r.player_display_name, jersey: r.player_jersey_number,
      time: number(r.avg_time_to_throw), depth: number(r.avg_intended_air_yards),
      cpoe: number(r.completion_percentage_above_expectation), expected: number(r.expected_completion_percentage),
      tight: number(r.aggressiveness), distance: number(r.max_completed_air_distance),
      completions: number(r.completions), attempts: number(r.attempts),
      yards: number(r.pass_yards), touchdowns: number(r.pass_touchdowns), picks: number(r.interceptions),
      throws,
    })
  }
  assert.ok(weeks.length > 0)
  file.seasons[season] = weeks.sort((a, b) => b.week - a.week || b.attempts - a.attempts)
  console.log(season, weeks.length, 'QB games', weeks.flatMap(w => w.throws).length, 'charted throws')
}
await writeFile(new URL('../src/passing.json', import.meta.url), JSON.stringify(file) + '\n')
