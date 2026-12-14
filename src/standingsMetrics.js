import { ownDivisionFirst, standingsGroups } from './espn.js'

// ESPN sometimes returns conference or league tables for older years. Only
// reject a feed if it explicitly labels a different season or competition.
function mismatched(node, season) {
  const year = node?.standings?.season?.year ?? node?.standings?.season ?? node?.season?.year
  const type = node?.standings?.seasonType
  return (year != null && Number(year) !== Number(season))
    || (type != null && Number(type) !== 2)
    || (node?.children ?? []).some(child => mismatched(child, season))
}

function numeric(value) {
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : null
}

function splitRate(value, league, season) {
  // Older NHL splits omit ties from the denominator.
  if (league === 'nhl' && season < 2006) return null
  const match = /^(\d+)-(\d+)(?:-(\d+))?$/.exec(value)
  if (!match) return null
  const [, w, l, third = '0'] = match
  const played = Number(w) + Number(l) + Number(third)
  return played ? (Number(w) + (league === 'nfl' ? Number(third) / 2 : 0)) / played : null
}

function standing(row, team, season) {
  const stats = Object.fromEntries(row.stats.map(s => [s.key, s.value]))
  const count = key => numeric(stats[key])
  const hockey = team.league === 'nhl'
  const wins = count('wins')
  const losses = count('losses')
  const ties = count('ties')
  const ot = hockey ? count('otLosses') : null
  // Some historical MLB feeds report a full scheduled slate even if a club
  // did not play every game. Use the actual record when available.
  const games = wins == null || losses == null || hockey ? count('gamesPlayed') : wins + losses + (ties ?? 0)
  const parts = [wins, losses]
  if (ties || (hockey && season < 2006 && ties != null)) parts.push(ties)
  if (hockey && (season >= 2000 || ot)) parts.push(ot)
  const scored = count('pointsFor')
  const allowed = count('pointsAgainst')
  const margin = scored != null && allowed != null ? scored - allowed : count('pointDifferential')
  const winPct = count('winPercent') ?? (games && wins != null ? (wins + (ties ?? 0) / 2) / games : null)
  const points = hockey ? count('points') : null
  const home = splitRate(stats.Home, team.league, season)
  const away = splitRate(stats.Road, team.league, season)
  return {
    ...row,
    key: String(row.id ?? row.team),
    own: String(row.id) === String(team.espnId),
    team: row.team.replace(/\s+/g, ' '),
    record: parts.every(Number.isFinite) ? parts.join('–') : '—',
    race: hockey ? points : winPct,
    forRate: games && scored != null ? scored / games : null,
    againstRate: games && allowed != null ? allowed / games : null,
    values: {
      wins, losses, ties, ot, points, winPct, scored, allowed, margin, home, away,
      behind: stats.gamesBehind === '-' ? 0 : count('gamesBehind'),
      streak: /^[WL]\d+$/.test(stats.streak) ? Number(stats.streak.slice(1)) * (stats.streak[0] === 'W' ? 1 : -1) : null,
    },
    text: {
      winPct: winPct?.toFixed(3).replace(/^0\./, '.'),
      behind: stats.gamesBehind === '-' ? '—' : count('gamesBehind'),
      margin: margin > 0 ? '+' + margin : margin,
      home: home == null ? null : stats.Home,
      away: away == null ? null : stats.Road,
      streak: stats.streak,
    },
  }
}

export function sortStandings(rows, key, direction) {
  return [...rows].sort((a, b) => {
    const left = a.values[key]
    const right = b.values[key]
    if (left == null || right == null) return Number(left == null) - Number(right == null)
    return (left - right) * (direction === 'ascending' ? 1 : -1)
  })
}

export function prepareStandings(data, team, season) {
  if (mismatched(data, season)) return []
  const primary = team.league === 'nhl' ? 'points' : 'winPct'
  return ownDivisionFirst(standingsGroups(data), team.espnId).map(group => ({
    name: group.name,
    rows: sortStandings(group.rows.map(row => standing(row, team, season)), primary, 'descending'),
  }))
}
