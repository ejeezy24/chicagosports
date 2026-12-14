import { statNumber } from './playerInsights.js'

// A .1 or .2 innings suffix means one or two outs. Keep the box-score
// notation on screen, but use thirds when scaling the chart.
function quantity(key, value) {
  if (key === 'IP' && /^\d+\.[12]$/.test(value)) {
    const [whole, outs] = value.split('.')
    return Number(whole) + Number(outs) / 3
  }
  return statNumber(value)
}

export function gamesPlayed(group, player) {
  if (!player) return null
  const key = group.columns.includes('GP') ? 'GP' : 'G'
  if (group.name === 'Skaters' && key === 'G') return null
  const games = statNumber(player.values[group.columns.indexOf(key)])
  return games > 0 ? games : null
}

const counts = new Set([
  'YDS', 'TD', 'CMP', 'ATT', 'INT', '1D', 'EPA', 'REC', 'YAC', 'TGT', 'SOLO', 'AST', 'SACK', 'TFL', 'PD', 'HIT',
  'FG', 'FGA', 'XP', 'XPA', 'PUNTS', 'IN20', 'AB', 'R', 'H', '2B', '3B', 'HR', 'RBI', 'BB', 'SO', 'SB',
  'ER', 'SV', 'GA', 'SA', 'P', 'S', 'PPG', 'PIM', 'GWG', 'SHG', '+/-', 'PTS', 'MIN', 'REB', 'STL', 'BLK', 'TOV',
])

// Match columns by stat key. Different feeds can omit a column (e.g. EPA)
// or return it in a different position. Never turn a missing value into 0.
export function playerComparison(sides, averages = false) {
  const [left, right] = sides
  const keys = left.group.metrics.filter(key => right.group.metrics.includes(key))
  return keys.map(key => {
    const perGame = averages && (counts.has(key) || (left.group.name === 'Skaters' && key === 'G'))
    function read(group, player) {
      const value = player.values[group.columns.indexOf(key)]
      const n = quantity(key, value)
      if (!perGame || n == null) return { text: value, n }
      const games = gamesPlayed(group, player)
      return games ? { text: (n / games).toFixed(2), n: n / games } : { text: null, n: null }
    }
    const stats = sides.map(({ group, player }) => read(group, player))
    const raw = stats.map(stat => stat.text)
    const values = stats.map(stat => stat.n)
    const ceiling = Math.max(0, ...sides.flatMap(({ group }) =>
      group.rows.map(p => read(group, p).n ?? 0)))
    const radar = values.every(n => n != null && n >= 0) && values.some(n => n > 0)
    return { key, raw, values, ceiling, radar, perGame }
  }).filter(row => row.values.some(n => n != null))
}

// Compare appearances, keeping every position even if one player missed a
// week or lacks that stat. An absent observation is a gap in the line.
export function matchingLogs(logs) {
  const available = logs.map(log => new Set(log.flatMap(game =>
    Object.keys(game.stats).filter(key => Number.isFinite(game.stats[key])))))
  return [...available[0]].filter(key => available[1].has(key))
}

export function appearanceRows(logs, key) {
  return Array.from({ length: Math.max(...logs.map(log => log.length)) }, (_, i) =>
    logs.map(log => log[i]?.stats[key] ?? null))
}
