// Pure parsers and mergers shared by live Bears nflverse API responses and
// browser analytics panels. Matches the schemas of impact{year}.json,
// passing.json, and bearsTracking.json without Node or React imports.

const numberOrNull = s => s !== '' && s != null && Number.isFinite(+s) ? +s : null
const round4 = value => value == null ? null : +value.toFixed(4)
const round3 = value => value !== '' && value != null && Number.isFinite(+value) ? +(+value).toFixed(3) : null
const playNames = { kickoff: 'Kickoff', punt: 'Punt', qb_spike: 'Spike' }
const normalizeTeam = code => ({ LA: 'LAR', WAS: 'WSH' })[code] ?? code

export const TRACKING_FIELDS = {
  Passing: ['completion_percentage', 'expected_completion_percentage', 'avg_time_to_throw', 'avg_intended_air_yards', 'aggressiveness'],
  Rushing: ['rush_yards', 'expected_rush_yards', 'avg_time_to_los', 'rush_yards_over_expected_per_att', 'percent_attempts_gte_eight_defenders'],
  Receiving: ['avg_yac', 'avg_expected_yac', 'avg_separation', 'avg_cushion', 'avg_intended_air_yards'],
}

function describePlay(r) {
  if (r.two_point_attempt === '1') return 'Two-point try · ' + r.two_point_conv_result
  if (r.play_type === 'field_goal') return r.kick_distance + '-yard field goal · ' + r.field_goal_result
  if (r.play_type === 'extra_point') return 'Extra point · ' + r.extra_point_result
  if (playNames[r.play_type]) return playNames[r.play_type] + (r.return_touchdown === '1' ? ' · Return TD' : '')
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

export function parseImpactRows(rows, year, sourceUrl, capturedAt = new Date().toISOString()) {
  const candidates = {}
  const targetYear = Number(year)
  for (const r of rows) {
    if (r.season_type !== 'REG' || +r.season !== targetYear) continue
    if (r.home_team !== 'CHI' && r.away_team !== 'CHI') continue
    const home = r.home_team === 'CHI'
    const opponent = home ? r.away_team : r.home_team
    const game = candidates[r.week] ??= {
      date: r.game_date,
      opponent: normalizeTeam(opponent),
      scored: +(home ? r.home_score : r.away_score),
      allowed: +(home ? r.away_score : r.home_score),
      plays: [],
      drives: {},
    }
    if (!['pass', 'run', 'punt', 'kickoff', 'field_goal', 'extra_point', 'qb_spike'].includes(r.play_type)) continue
    const wp = home ? 'home_wp' : 'away_wp'
    const before = numberOrNull(r[wp])
    const after = numberOrNull(r[wp + '_post'])
    if (before == null || after == null || !r.posteam) continue
    const rawSnap = ['pass', 'run'].includes(r.play_type) && r.two_point_attempt !== '1' &&
      r.qb_kneel !== '1' && r.qb_spike !== '1' && numberOrNull(r.epa) != null
    const snap = rawSnap && Boolean(
      r.fixed_drive && r.fixed_drive_result && numberOrNull(r.yardline_100) != null && numberOrNull(r.yards_gained) != null,
    )
    const dropback = r.pass === '1'
    const expected = numberOrNull(r.xpass)
    const type = !snap ? '' : dropback ? 'P' : 'R'
    const over = snap && expected != null ? Number(dropback) - expected : null
    const [us, them] = home ? [r.total_home_score, r.total_away_score] : [r.total_away_score, r.total_home_score]
    if (snap) game.drives[r.fixed_drive] = r.fixed_drive_result
    game.plays.push([
      +r.qtr, r.time, Number(r.posteam === 'CHI'), +r.down, +r.ydstogo, type,
      describePlay(r), snap ? numberOrNull(r.yards_gained) : null, round4(before), round4(after), +us, +them,
      snap ? round4(+r.epa) : null, round4(over), numberOrNull(r.yardline_100), snap ? +r.fixed_drive : null,
    ])
  }

  const games = {}
  for (const [week, game] of Object.entries(candidates)) {
    if (game.plays.length <= 60) continue
    if (!game.plays.some(p => p[0] >= 4)) continue
    if (!game.plays.every(p => p[8] >= 0 && p[8] <= 1 && p[9] >= 0 && p[9] <= 1)) continue
    games[week] = game
  }

  const weeks = Object.keys(games).map(Number).sort((a, b) => a - b)
  const latestWeek = weeks.at(-1)
  const latest = latestWeek != null ? games[latestWeek] : null
  const meta = {
    schemaVersion: 1,
    capturedAt,
    sourceUrls: [sourceUrl],
    coverage: [{
      teamKey: 'bears',
      season: targetYear,
      seasonType: 2,
      gameCount: weeks.length,
      latestGame: latest ? { id: `${targetYear}-W${latestWeek}`, idNamespace: 'nflverse-week', date: latest.date, week: latestWeek } : null,
    }],
  }
  return { url: sourceUrl, meta, games }
}

export function parsePassingRows(ngsRows, pbpRows, season) {
  const targetSeason = String(season)
  const validPbp = pbpRows.filter(p =>
    p.posteam === 'CHI' && p.season_type === 'REG' && p.pass_attempt === '1' &&
    p.sack !== '1' && p.qb_spike !== '1' && p.two_point_attempt !== '1' &&
    p.play_type !== 'no_play' && round3(p.air_yards) !== null &&
    ['left', 'middle', 'right'].includes(p.pass_location),
  )
  const weeks = []
  for (const r of ngsRows) {
    if (r.team_abbr !== 'CHI' || r.season_type !== 'REG' || String(r.season) !== targetSeason || !(Number(r.week) > 0)) continue
    const week = Number(r.week)
    const attempts = validPbp.filter(p => +p.week === week && p.passer_player_id === r.player_gsis_id)
    if (!attempts.length) continue
    const opponents = [...new Set(attempts.map(p => normalizeTeam(p.defteam)).filter(Boolean))]
    if (opponents.length !== 1) continue
    const throws = attempts.map(p => {
      const result = p.pass_touchdown === '1' ? 'TD' : p.interception === '1' ? 'INT' : p.complete_pass === '1' ? 'C' : 'I'
      return [
        p.pass_location[0], round3(p.air_yards), result, p.receiver_player_name ?? '',
        +p.qtr, p.time, round3(p.yards_gained), round3(p.epa),
      ]
    })
    weeks.push({
      week,
      opponent: opponents[0],
      name: r.player_display_name,
      jersey: r.player_jersey_number,
      time: round3(r.avg_time_to_throw),
      depth: round3(r.avg_intended_air_yards),
      cpoe: round3(r.completion_percentage_above_expectation),
      expected: round3(r.expected_completion_percentage),
      tight: round3(r.aggressiveness),
      distance: round3(r.max_completed_air_distance),
      completions: round3(r.completions),
      attempts: round3(r.attempts),
      yards: round3(r.pass_yards),
      touchdowns: round3(r.pass_touchdowns),
      picks: round3(r.interceptions),
      throws,
    })
  }
  return weeks.sort((a, b) => b.week - a.week || b.attempts - a.attempts)
}

export function joinPassingToSchedule(weeks = [], games = [], excludeWeeks = null) {
  const joined = []
  for (const w of weeks) {
    if (excludeWeeks && excludeWeeks.has(Number(w.week))) continue
    const game = games.find(g =>
      g?.completed && (!g.state || g.state === 'post') &&
      Number(g.week) === Number(w.week) &&
      /^\d+$/.test(String(g.id ?? '')) &&
      (!w.opponent || g.opponent?.abbr === w.opponent),
    )
    if (!game) continue
    joined.push({ ...w, id: String(game.id) })
  }
  return joined
}

export function parseTrackingRows(byCategoryRows, season) {
  const targetSeason = String(season)
  const out = {}
  for (const [category, keys] of Object.entries(TRACKING_FIELDS)) {
    const rows = byCategoryRows?.[category] ?? []
    for (const row of rows) {
      if (row.team_abbr !== 'CHI' || row.season_type !== 'REG' || !(Number(row.week) > 0) || String(row.season) !== targetSeason) continue
      const stats = keys.map(key => round3(row[key]))
      if (stats[0] == null || stats[1] == null || !row.player_gsis_id) continue
      const players = out[category] ??= {}
      const games = players[row.player_gsis_id] ??= {}
      games[row.week] = stats
    }
  }
  return out
}

export function mergeImpactArchives(base, live) {
  if (!base && !live) return null
  if (!base) return live
  if (!live) return base
  const games = { ...(base.games ?? {}), ...(live.games ?? {}) }
  const baseTime = Date.parse(base.meta?.capturedAt ?? '') || 0
  const liveTime = Date.parse(live.meta?.capturedAt ?? '') || 0
  const capturedAt = liveTime >= baseTime ? live.meta?.capturedAt ?? base.meta?.capturedAt : base.meta?.capturedAt
  return {
    ...base,
    ...live,
    games,
    meta: {
      ...(base.meta ?? {}),
      ...(live.meta ?? {}),
      ...(capturedAt ? { capturedAt } : {}),
    },
  }
}

export function mergePassingWeeks(baseWeeks = [], liveWeeks = []) {
  const byKey = new Map()
  for (const entry of baseWeeks) byKey.set(`${entry.id}:${entry.name}`, entry)
  for (const entry of liveWeeks) byKey.set(`${entry.id}:${entry.name}`, entry)
  return [...byKey.values()].sort((a, b) => b.week - a.week || b.attempts - a.attempts)
}

export function mergeTrackingSeason(baseSeason = null, liveSeason = null) {
  if (!baseSeason && !liveSeason) return null
  const merged = {}
  const categories = new Set([...Object.keys(baseSeason ?? {}), ...Object.keys(liveSeason ?? {})])
  for (const category of categories) {
    const basePlayers = baseSeason?.[category] ?? {}
    const livePlayers = liveSeason?.[category] ?? {}
    const players = {}
    const playerIds = new Set([...Object.keys(basePlayers), ...Object.keys(livePlayers)])
    for (const id of playerIds) {
      players[id] = { ...(basePlayers[id] ?? {}), ...(livePlayers[id] ?? {}) }
    }
    merged[category] = players
  }
  return merged
}

export function hasNewerCompletedWeek(games = [], knownWeeks = []) {
  const known = knownWeeks instanceof Set
    ? new Set([...knownWeeks].map(Number))
    : new Set([...(knownWeeks ?? [])].map(Number))
  return games.some(game =>
    Boolean(game?.completed) &&
    (!game.state || game.state === 'post') &&
    Number(game.week) > 0 &&
    !known.has(Number(game.week)),
  )
}

export function maxTrackingWeek(seasonTracking) {
  let max = 0
  for (const players of Object.values(seasonTracking ?? {})) {
    for (const weeks of Object.values(players ?? {})) {
      for (const week of Object.keys(weeks ?? {})) {
        const value = Number(week)
        if (Number.isFinite(value) && value > max) max = value
      }
    }
  }
  return max
}
