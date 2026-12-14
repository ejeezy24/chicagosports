import { parseCsv } from './players.js'

const source = 'https://github.com/nflverse/nflverse-data/releases/download/stats_player'
const fields = [
  'completions', 'attempts', 'passing_yards', 'passing_tds', 'passing_interceptions', 'passing_first_downs', 'passing_epa', 'sacks_suffered',
  'carries', 'rushing_yards', 'rushing_tds', 'rushing_first_downs', 'rushing_epa',
  'receptions', 'targets', 'receiving_yards', 'receiving_tds', 'receiving_first_downs', 'receiving_epa', 'receiving_yards_after_catch',
  'def_tackles_solo', 'def_tackle_assists', 'def_tackles_for_loss', 'def_sacks', 'def_interceptions', 'def_pass_defended', 'def_tds', 'def_qb_hits',
  'fg_made', 'fg_att', 'pat_made', 'pat_att', 'pt_att', 'pt_yards', 'pt_long', 'pt_inside_20',
]

// Aggregate only Chicago appearances. A player traded midseason can have a
// league-wide total under their latest team that includes games elsewhere.
export function footballWeeks(csv, team, season) {
  const rows = parseCsv(csv, r => r.team === team && +r.season === +season && r.season_type === 'REG')
  const players = new Map()
  let through = 0
  for (const row of rows) {
    const { player_id, player_display_name, position, headshot_url, opponent_team } = row
    const week = Number(row.week)
    if (!player_id || !player_display_name || !week || !opponent_team) continue
    const player = players.get(player_id) ?? { player_id, player_display_name, position, headshot_url, games: 0, log: [] }
    if (player.log.some(game => game.week === week)) continue
    const stats = {}
    for (const field of fields) {
      const raw = row[field]
      if (!raw || !Number.isFinite(+raw)) continue
      const value = Number(raw)
      const prev = player[field] ?? 0
      player[field] = field === 'pt_long' ? Math.max(prev, value) : prev + value
      // Missing fields are different from an explicit zero.
      stats[field] = field.endsWith('_epa') ? +value.toFixed(3) : value
    }
    player.log.push({ week, opponent: opponent_team, stats })
    player.games++
    through = Math.max(through, week)
    players.set(player_id, player)
  }
  for (const player of players.values()) {
    player.log.sort((a, b) => a.week - b.week)
    if (player.fg_att) player.fg_pct = player.fg_made / player.fg_att
  }
  return { team, season: +season, through, players: [...players.values()] }
}

export async function loadFootballWeeks(team, season) {
  const response = await fetch(source + '/stats_player_week_' + season + '.csv', { signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw new Error('nflverse responded ' + response.status)
  return footballWeeks(await response.text(), team, season)
}
