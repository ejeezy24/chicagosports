import { isCancelled } from './fan.js'

const rules = {
  mlb: { exponent: 1.83, close: 1 },
  nfl: { exponent: 2.37, close: 8 },
  nba: { exponent: 14, close: 5 },
  nhl: { exponent: 2, close: 1 },
}

export const closeGameMargin = (team) => rules[team.league].close

function validScore(value) {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) value = Number(value)
  return Number.isSafeInteger(value) && value >= 0
}

// scheduleEvents supplies chronological rows. Keep the first valid final for
// each event ID, so a stale live row cannot displace the official result.
function finals(games, season) {
  const seen = new Set()
  return games.filter((game) => {
    if (!game?.completed || game.state === 'in' || game.state === 'pre' || isCancelled(game)) return false
    // ESPN can return an adjacent season for historical queries. Some older
    // feeds omit the year entirely, so only reject known mismatches.
    if (season != null && game.season != null && Number(game.season) !== Number(season)) return false
    if (game.seasonType != null && Number(game.seasonType) !== 2) return false
    if (!['W', 'L', 'T'].includes(game.result) || !validScore(game.ourScore) || !validScore(game.theirScore)) return false
    const id = String(game.id ?? '').trim()
    if (!id || seen.has(id)) return false
    seen.add(id)
    return true
  })
}

function venueGroups(games) {
  const groups = { Home: [], Away: [], Neutral: [] }
  for (const game of games) groups[game.neutral ? 'Neutral' : game.home ? 'Home' : 'Away'].push(game)
  if (!groups.Neutral.length) delete groups.Neutral
  return groups
}

function totals() {
  return { played: 0, wins: 0, losses: 0, ties: 0, scored: 0, allowed: 0, differential: 0, winPct: 0 }
}

function addGame(stats, game) {
  stats.played++
  if (game.result === 'W') stats.wins++
  else if (game.result === 'L') stats.losses++
  else stats.ties++
  stats.scored += Number(game.ourScore)
  stats.allowed += Number(game.theirScore)
  stats.differential = stats.scored - stats.allowed
  stats.winPct = (stats.wins + stats.ties / 2) / stats.played
}

function formatRecord({ wins, losses, ties }, games, hockeySeason) {
  // NHL seasons use the ending year. The league added overtime losses in
  // 1999–2000, then replaced ties with shootouts in 2005–06.
  if (hockeySeason >= 2000) {
    const ot = games.filter((g) => g.result === 'L' && /\b(?:\d*OT|SO|overtime|shootout)\b/i.test(g.detail)).length
    const fields = [wins, losses - ot]
    if (ties || hockeySeason < 2006) fields.push(ties)
    return [...fields, ot].join('–')
  }
  return (ties ? [wins, losses, ties] : [wins, losses]).join('–')
}

/** Pythagorean expectation uses season-to-date scoring totals at each final. */
export function analyzeSeason(team, schedule = [], season) {
  const games = finals(schedule, season)
  if (!games.length) return null
  const { exponent } = rules[team.league]
  const close = closeGameMargin(team)
  const hockeySeason = team.league === 'nhl' ? season ?? games[0].season ?? Infinity : null
  const stats = totals()
  let run = 0
  const series = games.map((game, i) => {
    addGame(stats, game)
    run = game.result === games[i - 1]?.result ? run + 1 : 1
    const { wins, losses, scored, allowed, played, winPct, differential } = stats
    const a = scored ** exponent
    const b = allowed ** exponent
    const expectedWins = played * (a + b ? a / (a + b) : 0.5)
    return { game, played, net: wins - losses, expectedNet: 2 * expectedWins - played, winPct, differential, expectedWins }
  })

  const groups = {
    ...venueGroups(games),
    'Close games': games.filter((game) => Math.abs(game.ourScore - game.theirScore) <= close),
    'Last 10': games.slice(-10),
  }
  const splits = Object.entries(groups).map(([label, subset]) => {
    const split = totals()
    for (const game of subset) addGame(split, game)
    const { winPct, differential, played } = split
    return { label, record: formatRecord(split, subset, hockeySeason), winPct, differential, played }
  })
  return {
    ...stats, games, series, splits, exponent,
    record: formatRecord(stats, games, hockeySeason),
    streak: games.at(-1).result + run,
    expectedWins: series.at(-1).expectedWins,
    lastTenRecord: splits.at(-1).record,
  }
}

const month = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short' })
const day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'numeric', day: 'numeric' })

function averageScores(label, games) {
  const played = games.length
  const scored = games.reduce((sum, game) => sum + Number(game.ourScore), 0) / played
  const allowed = games.reduce((sum, game) => sum + Number(game.theirScore), 0) / played
  return { label, scored, allowed, played }
}

export function scoringGroups(schedule = [], groupBy = 'month') {
  const games = finals(schedule)
  if (groupBy === 'venue') {
    return Object.entries(venueGroups(games))
      .filter(([, subset]) => subset.length)
      .map(([label, subset]) => averageScores(label, subset))
  }
  // A doubleheader has two individual results, even with the same day label.
  const dated = games.filter((game) => Number.isFinite(Date.parse(game.date)))
  if (groupBy === 'recent') {
    return dated.slice(-10).map((game) => averageScores(day.format(new Date(game.date)), [game]))
  }
  const months = new Map()
  for (const game of dated) {
    const label = month.format(new Date(game.date))
    if (!months.has(label)) months.set(label, [])
    months.get(label).push(game)
  }
  return Array.from(months, ([label, subset]) => averageScores(label, subset))
}
