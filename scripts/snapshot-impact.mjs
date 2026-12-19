// node scripts/snapshot-impact.mjs [directory containing pbp2025.csv.gz and pbp2026.csv.gz]
// Keep only Chicago's recorded plays. The site matches by date, opponent and
// final score so a later fixture or another season can't inherit the chart.
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { strict as assert } from 'node:assert'
import { parseCsv } from '../src/players.js'

const number = s => s !== '' && Number.isFinite(+s) ? +s : null
const rounded = value => value == null ? null : +value.toFixed(4)
const names = { kickoff: 'Kickoff', punt: 'Punt', qb_spike: 'Spike' }

function describe(r) {
  if (r.two_point_attempt === '1') return 'Two-point try · ' + r.two_point_conv_result
  if (r.play_type === 'field_goal') return r.kick_distance + '-yard field goal · ' + r.field_goal_result
  if (r.play_type === 'extra_point') return 'Extra point · ' + r.extra_point_result
  if (names[r.play_type]) return names[r.play_type] + (r.return_touchdown === '1' ? ' · Return TD' : '')
  const qb = r.passer_player_name
  const target = r.receiver_player_name
  let title = r.play_type === 'run' ? (r.rusher_player_name || 'Rush') + (r.qb_scramble === '1' ? ' scramble' : ' rush')
    : r.sack === '1' ? (qb || 'QB') + ' sacked'
    : r.interception === '1' ? (qb || 'Pass') + ' intercepted'
    : r.incomplete_pass === '1' ? (qb || 'Pass') + ' incomplete'
    : [qb, target].filter(Boolean).join(' → ') || 'Pass'
  if (r.fumble_lost === '1') title += ' · Fumble lost'
  if (r.touchdown === '1') title += r.return_touchdown === '1' ? ' · Return TD' : ' · TD'
  if (r.safety === '1') title += ' · Safety'
  return title
}

for (const year of [2025, 2026]) {
  const url = 'https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_' + year + '.csv.gz'
  const bytes = process.argv[2] ? await readFile(process.argv[2] + '/pbp' + year + '.csv.gz')
    : await fetch(url, { signal: AbortSignal.timeout(90000) }).then(r => {
      assert.ok(r.ok, 'nflverse returned ' + r.status)
      return r.arrayBuffer()
    })
  const rows = parseCsv(gunzipSync(bytes).toString(), r => r.season_type === 'REG' && +r.season === year &&
    (r.home_team === 'CHI' || r.away_team === 'CHI'))
  const games = {}
  for (const r of rows) {
    const home = r.home_team === 'CHI'
    const opponent = home ? r.away_team : r.home_team
    const game = games[r.week] ??= {
      date: r.game_date, opponent: ({ LA: 'LAR', WAS: 'WSH' })[opponent] ?? opponent,
      scored: +(home ? r.home_score : r.away_score), allowed: +(home ? r.away_score : r.home_score), plays: [], drives: {},
    }
    if (!['pass','run','punt','kickoff','field_goal','extra_point','qb_spike'].includes(r.play_type)) continue
    const wp = home ? 'home_wp' : 'away_wp'
    const before = number(r[wp]), after = number(r[wp + '_post'])
    if (before == null || after == null || !r.posteam) continue
    const snap = ['pass','run'].includes(r.play_type) && r.two_point_attempt !== '1' &&
      r.qb_kneel !== '1' && r.qb_spike !== '1' && number(r.epa) != null
    const dropback = r.pass === '1'
    const expected = number(r.xpass)
    const type = !snap ? '' : dropback ? 'P' : 'R'
    const over = snap && expected != null ? Number(dropback) - expected : null
    const [us, them] = home ? [r.total_home_score, r.total_away_score] : [r.total_away_score, r.total_home_score]
    if (snap) {
      assert.ok(r.fixed_drive && r.fixed_drive_result && number(r.yardline_100) != null && number(r.yards_gained) != null)
      game.drives[r.fixed_drive] = r.fixed_drive_result
    }
    game.plays.push([+r.qtr, r.time, Number(r.posteam === 'CHI'), +r.down, +r.ydstogo, type,
      describe(r), snap ? number(r.yards_gained) : null, rounded(before), rounded(after), +us, +them,
      snap ? rounded(+r.epa) : null, rounded(over), number(r.yardline_100), snap ? +r.fixed_drive : null])
  }
  assert.ok(Object.keys(games).length)
  for (const game of Object.values(games)) {
    assert.ok(game.plays.length > 60 && game.plays.some(p => p[0] >= 4))
    assert.ok(game.plays.every(p => p[8] >= 0 && p[8] <= 1 && p[9] >= 0 && p[9] <= 1))
  }
  const weeks = Object.keys(games).map(Number).sort((a, b) => a - b)
  const latestWeek = weeks.at(-1)
  const latest = latestWeek != null ? games[latestWeek] : null
  const meta = {
    schemaVersion: 1,
    capturedAt: new Date().toISOString(),
    sourceUrls: [url],
    coverage: [{
      teamKey: 'bears',
      season: year,
      seasonType: 2,
      gameCount: weeks.length,
      latestGame: latest ? { id: `${year}-W${latestWeek}`, idNamespace: 'nflverse-week', date: latest.date, week: latestWeek } : null,
    }],
  }
  console.log(year, Object.keys(games).length, 'games', Object.values(games).map(g => g.plays.length))
  await writeFile(new URL('../src/impact' + year + '.json', import.meta.url), JSON.stringify({ url, meta, games }) + '\n')
}
