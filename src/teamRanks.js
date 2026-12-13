import { standingsGroups } from './espn.js'

const units = { mlb: 'Runs', nba: 'Points', nhl: 'Goals', nfl: 'Points' }

function divisionRate(record, league) {
  // The third field is OT losses in the modern NHL and ties in the NFL.
  const match = /^(\d+)-(\d+)(?:-(\d+))?(?:, .*PTS)?$/.exec(record)
  if (!match) return null
  const [, wins, losses, other = '0'] = match
  const played = Number(wins) + Number(losses) + Number(other)
  if (!played) return null
  return (Number(wins) + (league === 'nfl' ? Number(other) / 2 : 0)) / played
}

function rates(row, team, season) {
  const stats = Object.fromEntries(row.stats.map(({ key, value }) => [key, value]))
  const count = (key) => /^\d+$/.test(stats[key]) ? Number(stats[key]) : NaN
  // NBA and NFL standings can omit games played. NHL losses alone exclude OT.
  const games = stats.gamesPlayed != null || team.league === 'nhl'
    ? count('gamesPlayed')
    : count('wins') + count('losses') + (stats.ties == null ? 0 : count('ties'))
  if (!games) return {}
  const scored = count('pointsFor')
  const allowed = count('pointsAgainst')
  return {
    offense: scored / games,
    defense: allowed / games,
    margin: (scored - allowed) / games,
    // Older hockey records can include ties as well as overtime losses.
    division: team.league === 'nhl' && season < 2006
      ? null : divisionRate(stats.Intradivision ?? stats['vs. Div.'], team.league),
  }
}

// ESPN's statistics ranks can use different comparison groups. Rank the actual
// standings entries instead, using unrounded rates and shared places for ties.
export function teamRanks(data, team, season, conferenceOnly = false) {
  if (Number(data?.season?.year) !== Number(season)) return null
  const groups = standingsGroups(data)
  const mine = (row) => String(row.id) === String(team.espnId)
  const local = groups.find(group => group.rows.some(mine))
  if (!local || groups.length < 2 || groups.length !== data.children?.length) return null
  if (data.children.some(({ standings }) =>
    (standings?.season != null && Number(standings.season) !== Number(season))
    || (standings?.seasonType != null && Number(standings.seasonType) !== 2),
  )) return null

  const rows = conferenceOnly ? local.rows : groups.flatMap(group => group.rows)
  if (rows.length < 2 || rows.some(row => !row.id) || new Set(rows.map(row => String(row.id))).size !== rows.length) return null
  const entries = rows.map(row => rates(row, team, season))
  const selected = entries[rows.findIndex(mine)]
  const unit = units[team.league]
  const metrics = [
    { key: 'offense', label: unit + ' scored / game' },
    { key: 'defense', label: unit + ' allowed / game', lower: true },
    { key: 'margin', label: 'Margin / game' },
    { key: 'division', label: 'Division win rate' },
  ].flatMap(({ key, label, lower }) => {
    const values = entries.map(entry => entry[key])
    if (!values.every(Number.isFinite)) return []
    values.sort((a, b) => lower ? a - b : b - a)
    const value = selected[key]
    const rank = values.indexOf(value) + 1
    const tied = values[rank] === value
    const mid = Math.floor(values.length / 2)
    const median = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2
    return [{ key, label, value, rank, tied, median }]
  })
  if (!metrics.length) return null
  const conference = data.children.find(group => group.name === local.name)
  return { count: rows.length, conference: conference?.abbreviation || local.name, metrics }
}
