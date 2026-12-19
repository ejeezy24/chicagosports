import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getTeam } from './api.js'
import { TEAMS, accentFor, teamByKey } from './teams.js'
import { clampSeason, currentSeasonFor, seasonOptions } from './seasons.js'
import { GLOBAL_TABS, PRIMARY_TABS, SUBVIEWS, tabSection } from './tabs.js'
import { resolveState } from './urlState.js'
import { useUrlSync } from './useUrlSync.js'
import { useAsync } from './useAsync.js'
import { useLivePoll } from './useLivePoll.js'
import { Schedule } from './components/Schedule.jsx'
import { summarizeTeam } from './components/TeamPicker.jsx'
import { ClubBanner, SiteHeader, TeamTabs } from './components/SiteHeader.jsx'
import { Loading } from './components/ui.jsx'
import { TodayBoard } from './components/TodayBoard.jsx'
import { canonicalState } from './meta.js'
import { scoreboardDestination } from './gameDay.js'

import { Tonight } from './components/Tonight.jsx'
import { SpoilerGate } from './FanContext.jsx'
import { useInteractionMotion } from './useInteractionMotion.js'
import { TimeMachine } from './components/TimeMachine.jsx'
import { StadiumMap } from './components/StadiumMap.jsx'
import { Overview } from './components/Overview.jsx'

const TeamStats = lazy(() => import('./components/TeamStats.jsx').then(m => ({ default: m.TeamStats })))
const Roster = lazy(() => import('./components/Roster.jsx').then(m => ({ default: m.Roster })))
const Standings = lazy(() => import('./components/Standings.jsx').then(m => ({ default: m.Standings })))
const Showdown = lazy(() => import('./components/Showdown.jsx').then(m => ({ default: m.Showdown })))
const Rivalry = lazy(() => import('./components/Rivalry.jsx').then(m => ({ default: m.Rivalry })))
const SeasonHeatmap = lazy(() => import('./components/SeasonHeatmap.jsx').then(m => ({ default: m.SeasonHeatmap })))
const News = lazy(() => import('./components/News.jsx').then(m => ({ default: m.News })))
const Players = lazy(() => import('./components/Players.jsx'))
const CoachSim = lazy(() => import('./components/CoachSim.jsx'))
const Archive = lazy(() => import('./components/Archive.jsx').then(m => ({ default: m.Archive })))
const GreatGames = lazy(() => import('./components/GreatGames.jsx').then(m => ({ default: m.GreatGames })))
const PlayoffRace = lazy(() => import('./components/PlayoffRace.jsx').then(m => ({ default: m.PlayoffRace })))
const LineupBuilder = lazy(() => import('./components/LineupBuilder.jsx').then(m => ({ default: m.LineupBuilder })))

const store = {
  get(key, fallback) {
    try {
      return window.localStorage.getItem(key) ?? fallback
    } catch {
      return fallback
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value)
    } catch {
      /* private mode — not worth surfacing */
    }
  },
}

export default function App() {
  // Resolved once, before any state exists, so a deep link paints straight away
  // rather than flashing the default view. See urlState.js for why
  // `includeOlder` is derived from the season rather than taken at face value —
  // it is what stops the effect below from undoing a link to an old year.
  const [initial] = useState(() =>
    resolveState(window.location.search, store.get('cs.team', null)),
  )

  const [teamKey, setTeamKey] = useState(initial.teamKey)
  const team = teamByKey(teamKey)

  const [season, setSeason] = useState(initial.season)
  const [tab, setTab] = useState(initial.tab)
  const section = tabSection(tab)
  const subviews = SUBVIEWS[section] ?? null
  const [tonightRange, setTonightRange] = useState(initial.range ?? 'today')
  const [archiveView, setArchiveView] = useState(initial.archiveView)
  const [seasonType, setSeasonType] = useState(initial.seasonType)
  const [gameId, setGameId] = useState(initial.gameId)
  const [includeOlder, setIncludeOlder] = useState(initial.includeOlder)
  const [playerFocus, setPlayerFocus] = useState(null)

  const scrollToPanel = useCallback((nextTab) => {
    // Wait for React to replace the active panel before moving it into view.
    // This is especially important on phones, where the season dashboard is
    // tall enough that a tab change can otherwise appear to do nothing.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth'
        document.getElementById(`panel-${nextTab}`)?.scrollIntoView({ behavior, block: 'start' })
      })
    })
  }, [])

  const selectTab = useCallback((nextTab) => {
    if (nextTab !== 'schedule') {
      setSeasonType(2)
      setGameId(null)
    }
    setTab(nextTab)
    // Keep the club and season in sight when navigating from the top.
    if (window.scrollY > 120 || nextTab === 'coach') scrollToPanel(nextTab)
  }, [scrollToPanel])

  // URL restores and browser back/forward can activate a tab without going
  // through the click handler. Keep the tab strip itself in view while leaving
  // the page's vertical scroll position alone.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = document.getElementById(`tab-${section}`)
      const strip = active?.parentElement
      if (!strip) return
      const item = active.getBoundingClientRect()
      const viewport = strip.getBoundingClientRect()
      if (item.left < viewport.left) strip.scrollLeft += item.left - viewport.left
      else if (item.right > viewport.right) strip.scrollLeft += item.right - viewport.right
    })
    return () => cancelAnimationFrame(frame)
  }, [section])

  const moveTab = useCallback(
    (event, index) => {
      const last = PRIMARY_TABS.length - 1
      let nextIndex = null
      if (event.key === 'ArrowRight') nextIndex = index === last ? 0 : index + 1
      if (event.key === 'ArrowLeft') nextIndex = index === 0 ? last : index - 1
      if (event.key === 'Home') nextIndex = 0
      if (event.key === 'End') nextIndex = last
      if (nextIndex === null) return

      event.preventDefault()
      const nextTab = PRIMARY_TABS[nextIndex].id
      selectTab(nextTab)
      requestAnimationFrame(() => document.getElementById(`tab-${nextTab}`)?.focus())
    },
    [selectTab],
  )

  // Back and forward hand us a fully resolved state; applying it in one go keeps
  // React's batching from letting the effects below see a half-updated triple.
  const restore = useCallback((next) => {
    setTeamKey(next.teamKey)
    setSeason(next.season)
    setTab(next.tab)
    setTonightRange(next.range ?? 'today')
    setArchiveView(next.archiveView)
    setSeasonType(next.seasonType)
    setGameId(next.gameId)
    setIncludeOlder(next.includeOlder)
    setPlayerFocus(null)
  }, [])

  const getStoredTeam = useCallback(() => store.get('cs.team', null), [])
  useUrlSync(
    { teamKey, season, tab, range: tonightRange, archiveView, seasonType, gameId, includeOlder },
    restore,
    getStoredTeam,
  )

  const selectTeam = useCallback((nextTeam) => {
    setGameId(null)
    store.set('cs.team', nextTeam)
    const target = teamByKey(nextTeam)
    if (season === currentSeasonFor(team)) setSeason(currentSeasonFor(target))
    else if (season < target.modernFrom) setIncludeOlder(true)
    if (tab === 'coach' && nextTeam !== 'bears') setTab('overview')
    setTeamKey(nextTeam)
  }, [season, team, tab])

  const selectGame = useCallback((row) => {
    const next = scoreboardDestination(row)
    if (!next) return
    restore(next)
  }, [restore])

  const selectSeasonType = useCallback((nextType) => {
    setGameId(null)
    setSeasonType(nextType)
  }, [])

  // Clamp a carried archive season to the new club’s coverage.
  // Note: cs.team is persisted only on explicit club selection, never on mount
  // or URL restore, so first-time visitors continue landing on Chicago Tonight.
  useEffect(() => {
    setSeason((s) => clampSeason(team, s))
    setPlayerFocus(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamKey])

  const seasons = useMemo(
    () => seasonOptions(team, { includeOlder }),
    [team, includeOlder],
  )

  // If the user was looking at an older season and unticks the box, snap back.
  useEffect(() => {
    if (!seasons.includes(season)) setSeason(seasons[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasons])

  useEffect(() => {
    setPlayerFocus(null)
  }, [season])

  const openPlayer = useCallback((name) => {
    setPlayerFocus(name)
    selectTab('players')
  }, [selectTab])

  const overviewState = useAsync(
    ({ fresh }) =>
      Promise.all(
        TEAMS.map((t) =>
          getTeam(t, { fresh })
            .then((payload) => [t.key, summarizeTeam(payload)])
            .catch(() => [t.key, null]),
        ),
      ).then(Object.fromEntries),
    [],
  )

  // The strip is on screen whichever tab is open, so it polls independently of
  // the schedule panel.
  useLivePoll(
    overviewState.refresh,
    Object.values(overviewState.data ?? {}).some((v) => v?.live),
  )

  const accent = accentFor(team)
  const teamOverview = overviewState.data?.[team.key]
  const globalTab = GLOBAL_TABS.find((entry) => entry.id === tab)
  const panelRef = useRef(null)
  useInteractionMotion(panelRef, `${team.key}:${season}:${tab}:${archiveView}:${seasonType}`)

  useEffect(() => {
    const meta = canonicalState({ team, season, tab, range: tonightRange, archiveView, seasonType, gameId, includeOlder }, window.location.origin)
    document.title = meta.title
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', meta.url)
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', meta.url)
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', meta.title)
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', meta.description)
    document.querySelector('meta[name="description"]')?.setAttribute('content', meta.description)
    document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', meta.title)
    document.querySelector('meta[name="twitter:description"]')?.setAttribute('content', meta.description)
  }, [team, season, tab, tonightRange, archiveView, seasonType, gameId, includeOlder])

  return (
    <div
      className="team-theme" data-club={team.key}
      style={{ '--team-primary': team.color, '--team-secondary': team.accent ?? team.color }}
    >
    <div className="app" style={{ '--team': accent }}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteHeader team={team} overview={overviewState.data} globalTab={globalTab} onTab={selectTab}
        season={season} seasons={seasons} onSeason={year => { setGameId(null); setSeason(year) }}
        onTeam={key => { selectTeam(key); if (globalTab) selectTab('overview') }} />
      <ClubBanner team={team} globalTab={globalTab} info={teamOverview} season={season}
        includeOlder={includeOlder} onOlderChange={setIncludeOlder} />
      {!globalTab && <TeamTabs team={team} tab={tab} onTab={selectTab} onMove={moveTab} />}

      <main className="frame" id="main-content">
        <div ref={panelRef} id={`panel-${tab}`} role={globalTab ? undefined : 'tabpanel'} aria-labelledby={globalTab ? undefined : `tab-${section}`} tabIndex={-1}>
          {subviews && (
            <div className="subview-bar">
              <div className="segmented" role="group" aria-label={section === 'schedule' ? 'Schedule views' : 'Player views'}>
                {subviews.map((view) => (
                  <button key={view.id} type="button" aria-pressed={tab === view.id} onClick={() => selectTab(view.id)}>
                    {view.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Unmount outgoing controls immediately even while a new panel loads. */}
          <Suspense key={tab} fallback={<Loading />}>
            {tab === 'overview' && (
              <SpoilerGate scope={`overview:${team.key}:${season}`} label="season analytics">
                <Overview key={team.key + season} team={team} season={season} onTab={selectTab}
                  onGame={game => selectGame({ teamKey, eventSeason: season, eventId: game.id, date: game.date, seasonType: 2 })} />
              </SpoilerGate>
            )}
            {tab === 'coach' && <CoachSim />}
            {tab === 'greatgames' && <GreatGames key={team.key + season} team={team} season={season} />}
            {tab === 'playoffrace' && <PlayoffRace key={team.key + season} team={team} season={season} />}
            {tab === 'tonight' && <Tonight range={tonightRange} onRangeChange={setTonightRange} onSelectGame={selectGame} />}
            {tab === 'news' && <News key={team.key} team={team} />}
            {tab === 'lineup' && <LineupBuilder key={team.key} team={team} />}
            {tab === 'timemachine' && <TimeMachine onExplore={(nextTeam, nextSeason) => {
              restore(resolveState(`?team=${nextTeam}&season=${nextSeason}&tab=archive`, nextTeam))
              scrollToPanel('archive')
            }} />}
            {tab === 'stadiums' && <StadiumMap team={team} />}
            {tab === 'heatmap' && <SeasonHeatmap key={team.key + season} team={team} season={season} heatmap />}
            {tab === 'rivalry' && <Rivalry key={team.key + season} team={team} season={season} />}
            {tab === 'showdown' && <Showdown key={team.key + season} team={team} season={season} />}
            {/* Keyed so switching team or season remounts panels with clean state. */}
            {tab === 'archive' && (
              <SpoilerGate scope={`archive:${team.key}:${season}`} label="archive results"><Archive key={`arc-${team.key}-${season}`} team={team} season={season} seasons={seasons} view={archiveView} onViewChange={setArchiveView} /></SpoilerGate>
            )}
            {tab === 'schedule' && (
              <Schedule key={`sch-${team.key}-${season}-${seasonType}`} team={team} season={season} seasonType={seasonType} onSeasonTypeChange={selectSeasonType} gameId={gameId} onGameChange={setGameId} />
            )}
            {tab === 'roster' && (
              <Roster key={`ros-${team.key}-${season}`} team={team} season={season} onOpenPlayer={openPlayer} />
            )}
            {tab === 'players' && (
              <SpoilerGate scope={`players:${team.key}:${season}`} label="player stats"><Players key={`plr-${team.key}-${season}-${playerFocus ?? ''}`} team={team} season={season} focusName={playerFocus} /></SpoilerGate>
            )}
            {tab === 'stats' && (
              <SpoilerGate scope={`stats:${team.key}:${season}`} label="team stats"><TeamStats key={`sta-${team.key}-${season}`} team={team} season={season} /></SpoilerGate>
            )}
            {tab === 'standings' && (
              <SpoilerGate scope={`standings:${team.key}:${season}`} label="standings"><Standings key={`std-${team.key}-${season}`} team={team} season={season} /></SpoilerGate>
            )}
          </Suspense>
        </div>
      </main>

      {tab !== 'tonight' && <div className="frame city-board"><TodayBoard onSelect={selectGame} /></div>}
      <footer className="frame foot">
        Data from ESPN, NBA, MLB, the NHL, and nflverse · coverage varies by era · times shown in Chicago time
        <br />
        Unofficial and unaffiliated with ESPN or any club. · <a href="/heroes/credits.html">Photo credits</a>
        <details className="methodology">
          <summary>About the data</summary>
          <p>Live league feeds power current schedules and statistics. Historical coverage varies by team and season. Archive stories and franchise records link to their official sources. Favorites stay in this browser and are not uploaded.</p>
        </details>
      </footer>
    </div>
    </div>
  )
}
