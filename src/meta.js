import { seasonLabel } from './seasons.js'

const ARCHIVE_LABELS = {
  story: 'Season story', compare: 'Compare', history: 'Timeline', records: 'Leaders',
  rivalries: 'Rivalries', search: 'Search', favorites: 'Favorites',
}
const TAB_LABELS = { coach: 'Coach sim', overview: 'Season overview', news: 'Team news', lineup: 'All-time lineup', timemachine: 'Time Machine', stadiums: 'Stadium Explorer', schedule: 'Schedule & scores', archive: 'Chicago archive', roster: 'Roster', players: 'Player stats', stats: 'Team stats', standings: 'Standings', greatgames: 'Great game finder', playoffrace: 'Playoff race', heatmap: 'Season heatmap', rivalry: 'Rivalries', showdown: 'Season showdown', tonight: 'Chicago Tonight', mygames: 'My Games', arcade: 'Daily Arcade' }

export function canonicalState({ team, season, tab, archiveView = 'story', seasonType = 2, gameId = null, includeOlder = false }, origin) {
  const params = new URLSearchParams({ team: team.key, season: String(season), tab })
  if (tab === 'archive' && archiveView !== 'story') params.set('view', archiveView)
  if (tab === 'schedule' && seasonType !== 2) params.set('type', String(seasonType))
  if (tab === 'schedule' && gameId) params.set('game', gameId)
  if (includeOlder) params.set('older', '1')
  const section = gameId && tab === 'schedule'
    ? 'Game details'
    : tab === 'archive' ? ARCHIVE_LABELS[archiveView] ?? 'Chicago archive' : TAB_LABELS[tab] ?? 'Chicago sports'
  const label = seasonLabel(team, season)
  return {
    url: `${origin}/?${params}`,
    title: `${label} ${team.name} ${section} | Chicago Sports`,
    description: `${section} for the ${label} ${team.name}, with Chicago schedules, scores, statistics, and history.`,
  }
}
