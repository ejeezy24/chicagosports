import { espnPlayerStats, mlbPlayerStats, nbaPlayerStats, nflPlayerStats, nhlPlayerStats } from './players.js'

export function statNumber(value) {
  if (value == null || String(value).trim() === '') return null
  const str = String(value).replaceAll(',', '').replace(/%$/, '')
  if (/^\d+:\d\d$/.test(str)) {
    const [minutes, seconds] = str.split(':').map(Number)
    return minutes + seconds / 60
  }
  return Number.isFinite(Number(str)) ? Number(str) : null
}

export function sortPlayers(rows, index, descending = true) {
  return [...rows].sort((a, b) => {
    const x = statNumber(a.values[index])
    const y = statNumber(b.values[index])
    if (x == null || y == null) return Number(x == null) - Number(y == null)
    return descending ? y - x : x - y
  })
}

const priorities = {
  Passing: ['YDS', 'TD', 'CMP%', 'EPA', 'CMP', 'ATT', '1D'],
  Rushing: ['YDS', 'TD', 'YPC', 'EPA', 'ATT', '1D'],
  Receiving: ['YDS', 'REC', 'TD', 'YAC', 'TGT', '1D', 'EPA'],
  Defense: ['SOLO', 'AST', 'SACK', 'INT', 'TFL', 'PD', 'HIT'],
  Kicking: ['FG', 'FGA', 'FG%', 'XP', 'XPA'],
  Punting: ['YDS', 'PUNTS', 'LNG', 'IN20'],
  Hitting: ['HR', 'RBI', 'AVG', 'OPS', 'H', 'R', 'SB'],
  Pitching: ['SO', 'W', 'ERA', 'WHIP', 'IP', 'SV'],
  Skaters: ['P', 'G', 'A', 'S', 'PPG', 'GWG'],
  Goalies: ['SV', 'W', 'SV%', 'GAA', 'GS', 'SO'],
  Basketball: ['PTS', 'REB', 'AST', 'FG%', 'STL', 'BLK', '3P%'],
}

export const metricNames = {
  CMP: 'Completions', ATT: 'Attempts', YDS: 'Yards', TD: 'Touchdowns', INT: 'Interceptions',
  EPA: 'Expected points added', 'CMP%': 'Completion rate', '1D': 'First downs', YPC: 'Yards per carry', YAC: 'Yards after catch',
  REC: 'Receptions', TGT: 'Targets', SOLO: 'Solo tackles', AST: 'Assists', SACK: 'Sacks', TFL: 'Tackles for loss', PD: 'Passes defended', HIT: 'QB hits',
  PUNTS: 'Punts', LNG: 'Longest punt', IN20: 'Inside the 20', FG: 'Field goals', FGA: 'Field goal attempts', 'FG%': 'Field goal percentage',
  XP: 'Extra points', XPA: 'Extra point attempts', HR: 'Home runs', RBI: 'Runs batted in', H: 'Hits', R: 'Runs', SB: 'Stolen bases',
  OPS: 'On-base plus slugging', AVG: 'Batting average', SO: 'Strikeouts', ERA: 'Earned run average', WHIP: 'Walks and hits per inning',
  BB: 'Walks', ER: 'Earned runs', IP: 'Innings pitched', W: 'Wins', P: 'Points', A: 'Assists', G: 'Goals', S: 'Shots', PPG: 'Power-play goals',
  GWG: 'Game-winning goals', SV: 'Saves', 'SV%': 'Save percentage', GA: 'Goals against', SA: 'Shots against', GAA: 'Goals against average',
  PTS: 'Points', REB: 'Rebounds', BLK: 'Blocks', STL: 'Steals', MIN: 'Minutes', '3P%': 'Three-point percentage',
}

export function metricName(key, category) {
  if (key === 'G' && category !== 'Skaters') return 'Games'
  if (key === 'SO' && category === 'Goalies') return 'Shutouts'
  if (key === 'ATT' && category === 'Rushing') return 'Carries'
  if (key === 'AST' && category === 'Defense') return 'Assisted tackles'
  return metricNames[key] ?? key
}

const nflFields = {
  Passing: { YDS: 'passing_yards', TD: 'passing_tds', CMP: 'completions', ATT: 'attempts', INT: 'passing_interceptions', '1D': 'passing_first_downs', EPA: 'passing_epa' },
  Rushing: { YDS: 'rushing_yards', TD: 'rushing_tds', ATT: 'carries', '1D': 'rushing_first_downs', EPA: 'rushing_epa' },
  Receiving: { YDS: 'receiving_yards', REC: 'receptions', TD: 'receiving_tds', TGT: 'targets', YAC: 'receiving_yards_after_catch', '1D': 'receiving_first_downs', EPA: 'receiving_epa' },
  Defense: { SOLO: 'def_tackles_solo', AST: 'def_tackle_assists', SACK: 'def_sacks', TFL: 'def_tackles_for_loss', INT: 'def_interceptions', PD: 'def_pass_defended', HIT: 'def_qb_hits' },
  Kicking: { FG: 'fg_made', FGA: 'fg_att', XP: 'pat_made', XPA: 'pat_att' },
  Punting: { YDS: 'pt_yards', PUNTS: 'pt_att', LNG: 'pt_long', IN20: 'pt_inside_20' },
}

function mapValues(source, fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, statNumber(source[field])]))
}

function footballGroups(data, team) {
  const players = new Map(data.players.map(p => [p.player_id, p]))
  return nflPlayerStats(data, team.abbr).map(group => {
    const fields = nflFields[group.name]
    const extras = Object.keys(fields).filter(key => !group.columns.includes(key))
    if (group.name === 'Passing') extras.push('CMP%')
    if (group.name === 'Rushing') extras.push('YPC')
    const columns = extras.filter(key => group.rows.some(row => {
      const p = players.get(row.id)
      return key === 'CMP%' || key === 'YPC' || p?.[fields[key]] != null
    }))
    return { ...group, columns: [...group.columns, ...columns], rows: group.rows.map(row => {
      const p = players.get(row.id)
      if (!p) return row
      const extra = columns.map(key => {
        if (key === 'CMP%') return p.attempts > 0 ? (100 * p.completions / p.attempts).toFixed(1) + '%' : '—'
        if (key === 'YPC') return p.carries > 0 ? (p.rushing_yards / p.carries).toFixed(2) : '—'
        const value = statNumber(p[fields[key]])
        return value == null ? '—' : key === 'EPA' ? value.toFixed(1) : String(value)
      })
      const log = p.log?.map(({ week, opponent, stats }) => ({
        week, opponent, label: 'W' + week, title: 'Week ' + week + ' · ' + opponent, stats: mapValues(stats, fields),
      })) ?? []
      return { ...row, headshot: p.headshot_url, log, values: [...row.values, ...extra] }
    }) }
  })
}

function basketballGroups(data) {
  const columns = ['PTS', 'REB', 'AST', 'FG%']
  const players = new Map()
  for (const group of espnPlayerStats(data)) {
    for (const row of group.rows) {
      const player = players.get(row.id) ?? { ...row, values: columns.map(() => '—') }
      group.columns.forEach((key, index) => {
        const target = columns.indexOf(key)
        if (target !== -1) player.values[target] = row.values[index]
      })
      players.set(row.id, player)
    }
  }
  return [{ name: 'Per game', rows: [...players.values()], columns }]
}

export function playerGroups(data, team) {
  if (!data) return []
  let groups
  if (team.league === 'nfl' && Array.isArray(data.players)) groups = footballGroups(data, team)
  else if (team.league === 'mlb') groups = mlbPlayerStats(data, team.mlbId)
  else if (team.league === 'nhl' && (data.skaters || data.goalies)) {
    const portraits = new Map([...(data.skaters ?? []), ...(data.goalies ?? [])].filter(Boolean).map(p => [p.playerId, p.headshot]))
    groups = nhlPlayerStats(data).map(g => ({ ...g, rows: g.rows.map(p => ({ ...p, headshot: portraits.get(p.id) })) }))
  } else if (team.league === 'nba') groups = data.players ? nbaPlayerStats(data) : basketballGroups(data)
  else groups = espnPlayerStats(data)
  return groups.filter(g => g.rows.length && g.columns.length).map(group => {
    const order = priorities[team.league === 'nba' ? 'Basketball' : group.name] ?? ['PTS', 'YDS']
    const metrics = [...new Set([...order, ...group.columns])]
      .filter(key => group.columns.includes(key) && group.rows.some(row => statNumber(row.values[group.columns.indexOf(key)]) != null))
    const rows = sortPlayers(group.rows, group.columns.indexOf(metrics[0]))
    return { ...group, rows, metrics }
  })
}

const otherFields = {
  Hitting: { H: 'hits', RBI: 'rbi', HR: 'homeRuns', R: 'runs', BB: 'baseOnBalls', SB: 'stolenBases', SO: 'strikeOuts' },
  Pitching: { SO: 'strikeOuts', H: 'hits', ER: 'earnedRuns', BB: 'baseOnBalls', HR: 'homeRuns' },
  Skaters: { P: 'points', G: 'goals', A: 'assists', S: 'shots', '+/-': 'plusMinus', PPG: 'powerPlayGoals', GWG: 'gameWinningGoals' },
  Goalies: { SA: 'shotsAgainst', GA: 'goalsAgainst' },
}

const shortDate = date => Number(date.slice(5, 7)) + '/' + Number(date.slice(8, 10))
function dated(date, opponent, stats) {
  const label = shortDate(date)
  return { date, label, title: label + ' · ' + opponent, stats }
}

export function parsePlayerLog(data, team, season, group) {
  if (!data) return []
  let entries = []
  if (team.league === 'mlb') {
    const splits = data.stats?.[0]?.splits ?? []
    entries = splits.filter(s => +s.season === +season && s.gameType === 'R' && s.team?.id === +team.mlbId && s.date && s.stat)
      .map(s => dated(s.date, s.opponent?.name ?? 'MLB', mapValues(s.stat, otherFields[group])))
  } else if (team.league === 'nhl' && +data.seasonId === +(String(season - 1) + season) && +data.gameTypeId === 2) {
    entries = (data.gameLog ?? []).filter(g => g.teamAbbrev === team.abbr && g.gameDate).map(g => {
      const stats = mapValues(g, otherFields[group])
      if (group === 'Goalies' && stats.SA != null && stats.GA != null) stats.SV = stats.SA - stats.GA
      return dated(g.gameDate, g.opponentAbbrev, stats)
    })
  } else if (team.league === 'nba') {
    const regular = data.seasonTypes?.find(t => t.displayName === (season - 1) + '-' + String(season).slice(-2) + ' Regular Season')
    const games = regular?.categories?.flatMap(category => category.events ?? []) ?? []
    for (const game of games) {
      const event = data.events?.[game.eventId]
      if (!event?.gameDate || !game.stats || ![event.homeTeamId, event.awayTeamId].map(String).includes(team.espnId)) continue
      if (event.opponent?.abbreviation === team.abbr) continue
      const stats = Object.fromEntries(['PTS', 'REB', 'AST', 'STL', 'BLK', 'MIN'].map(key => [key, statNumber(game.stats[data.labels.indexOf(key)])]))
      const date = new Date(event.gameDate).toLocaleDateString('sv-SE', { timeZone: 'America/Chicago' })
      entries.push(dated(date, event.opponent?.abbreviation, stats))
    }
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date))
}
