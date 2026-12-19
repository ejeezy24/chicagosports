import { seasonLabel } from './seasons.js'
import { GLOBAL_TABS } from './tabs.js'
import { toSearch } from './urlState.js'

const ARCHIVE_LABELS = {
  story: 'Season story', compare: 'Compare', history: 'Timeline', records: 'Leaders',
  rivalries: 'Rivalries', search: 'Search', favorites: 'Favorites',
}
const TAB_LABELS = { coach: 'Coach sim', overview: 'Season overview', news: 'Team news', lineup: 'All-time lineup', timemachine: 'Time Machine', stadiums: 'Stadium Explorer', schedule: 'Schedule & scores', archive: 'Chicago archive', roster: 'Roster', players: 'Player stats', stats: 'Team stats', standings: 'Standings', greatgames: 'Great game finder', playoffrace: 'Playoff race', heatmap: 'Season heatmap', rivalry: 'Rivalries', showdown: 'Season showdown', tonight: 'Chicago Tonight' }
const isGlobalTab = (tab) => GLOBAL_TABS.some((entry) => entry.id === tab)

export function canonicalState({ team, season, tab, range = 'today', archiveView = 'story', seasonType = 2, gameId = null, includeOlder = false }, origin) {
  const search = toSearch({ teamKey: team.key, season, tab, range, archiveView, seasonType, gameId, includeOlder })
  if (isGlobalTab(tab)) {
    const section = TAB_LABELS[tab] ?? 'Chicago Sports'
    return {
      url: `${origin}/${search}`,
      title: `${section} | Chicago Sports`,
      description: `${section} across the Chicago Cubs, White Sox, Bears, Bulls, and Blackhawks.`,
    }
  }
  const section = gameId && tab === 'schedule'
    ? 'Game details'
    : tab === 'archive' ? ARCHIVE_LABELS[archiveView] ?? 'Chicago archive' : TAB_LABELS[tab] ?? 'Chicago sports'
  const label = seasonLabel(team, season)
  return {
    url: `${origin}/${search}`,
    title: `${label} ${team.name} ${section} | Chicago Sports`,
    description: `${section} for the ${label} ${team.name}, with Chicago schedules, scores, statistics, and history.`,
  }
}
