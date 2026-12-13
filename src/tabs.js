// The panels, in the order they appear. Lives apart from App.jsx so urlState.js
// can validate a `tab` parameter without importing a component.
export const TABS = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview' },
  { id: 'schedule', label: 'Schedule & scores', shortLabel: 'Schedule' },
  { id: 'greatgames', label: 'Game finder', shortLabel: 'Game finder' },
  { id: 'roster', label: 'Roster', shortLabel: 'Roster' },
  { id: 'players', label: 'Player stats', shortLabel: 'Players' },
  { id: 'stats', label: 'Team stats', shortLabel: 'Team stats' },
  { id: 'news', label: 'Team news', shortLabel: 'News' },
  { id: 'heatmap', label: 'Heatmap', shortLabel: 'Heatmap' },
  { id: 'lineup', label: 'All-time lineup', shortLabel: 'Lineup' },
  { id: 'playoffrace', label: 'Playoff race', shortLabel: 'Playoff race' },
  { id: 'rivalry', label: 'Rivalries', shortLabel: 'Rivalries' },
  { id: 'showdown', label: 'Showdown', shortLabel: 'Showdown' },
  { id: 'archive', label: 'Chicago archive', shortLabel: 'Archive' },
  { id: 'standings', label: 'Standings', shortLabel: 'Standings' },
]

const bearsTabs = [TABS[0], { id: 'coach', label: 'Coach sim', shortLabel: 'Coach sim' }, ...TABS.slice(1)]
export const tabsFor = team => team.key === 'bears' ? bearsTabs : TABS

export const DEFAULT_TAB = TABS[0].id

export const GLOBAL_TABS = [
  { id: 'tonight', label: 'Chicago Tonight' },
  { id: 'mygames', label: 'My Games' },
  { id: 'arcade', label: 'Daily Arcade' },
  { id: 'timemachine', label: 'Time Machine' },
  { id: 'stadiums', label: 'Stadium Explorer' },
]
export const isTab = (id) => [...bearsTabs, ...GLOBAL_TABS].some((t) => t.id === id)
