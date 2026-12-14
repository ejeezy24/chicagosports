import { useMemo, useRef, useState } from 'react'
import { ArrowUp, CalendarPlus, Grid3x3 } from 'lucide-react'
import { currentSeasonFor, seasonLabel } from '../seasons.js'
import { isPartialSchedule } from '../coverage.js'
import { useSchedule } from '../useSchedule.js'
import { useFan, SpoilerGate } from '../FanContext.jsx'
import { filterGames, gameKey, isCancelled, seasonSummary } from '../fan.js'
import { calendarGames, downloadCalendar } from '../calendar.js'
import { formatDate, formatTime, isSameDay, monthKey } from '../format.js'
import { groupedMonths } from '../scheduleTools.js'
import { Async, Panel } from './ui.jsx'
import { GameCard } from './GameCard.jsx'
import { DEFAULT_FILTERS, ScheduleFilters } from './ScheduleFilters.jsx'
import '../schedule-view.css'
import '../season-heatmap.css'

// Fixed breaks keep a margin the same shade when narrowing the selection.
const BREAKS = { baseball: [1, 2, 4], hockey: [1, 2, 3], basketball: [4, 9, 19], football: [3, 7, 14] }
const signed = number => number > 0 ? '+' + number : String(number).replace('-', '−')

export function SeasonHeatmap({ team, season, heatmap = false }) {
  const [seasonType, setSeasonType] = useState(2)
  const [newestFirst, setNewestFirst] = useState(() => Number(season) === Number(currentSeasonFor(team)))
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [selectedId, setSelectedId] = useState(null)
  const { state, games } = useSchedule(team, season, seasonType)
  const visibleGames = useMemo(() => filterGames(games, filters), [games, filters])
  const ordered = newestFirst ? [...visibleGames].reverse() : visibleGames
  const partial = isPartialSchedule(team, season)
  const summary = seasonSummary(visibleGames)
  const exportable = calendarGames(visibleGames)
  const detail = useRef(null)
  const sourceTile = useRef(null)
  const selected = visibleGames.find((g) => gameKey(team, g) === selectedId)
  const jump = ref => requestAnimationFrame(() => {
    ref.current?.focus({ preventScroll: true })
    ref.current?.scrollIntoView({ block: ref === detail ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  })
  const pick = (key, button) => {
    setSelectedId(key)
    sourceTile.current = button
    jump(detail)
  }
  return <div className="schedule-view heatmap-view">
  <Panel title={<><Grid3x3 aria-hidden="true" />{seasonLabel(team, season)} {heatmap ? 'season heatmap' : 'schedule'}</>}
    note={partial ? 'This archive contains only part of the season. Records and scoring totals are unavailable.' : null}
    aside={<div className="panel-controls"><div className="segmented">{team.seasonTypes.map((type) => <button key={type.id} aria-pressed={seasonType === type.id} onClick={() => { setSeasonType(type.id); setFilters(DEFAULT_FILTERS); setSelectedId(null) }}>{type.label}</button>)}</div></div>}>
    <Async state={state} what="the schedule" isEmpty={() => games.length === 0} empty="No games published for this season and game type.">
      {() => <>
        <ScheduleFilters games={games} filters={filters} setFilters={change => { setFilters(change); setSelectedId(null) }} />
        <div className="list-toolbar"><span role="status">{visibleGames.length} of {games.length} games</span><div className="action-row">
          {!heatmap ? <button className="pixel-button" onClick={() => setNewestFirst((v) => !v)}>{newestFirst ? 'Newest first' : 'Oldest first'}</button> : null}
          {visibleGames.some((g) => isSameDay(g.date)) && !heatmap ? <button className="pixel-button" onClick={() => document.querySelector('.today-card')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })}>Today</button> : null}
          <button className="pixel-button" disabled={!exportable.length} onClick={() => downloadCalendar(team, visibleGames)}><CalendarPlus size={16} aria-hidden="true" />Export {exportable.length} to calendar</button>
        </div></div>
        <details className="schedule-calendar-help"><summary>Calendar export details</summary><p className="micro-note">Downloads omit TBD, postponed and cancelled games. Times do not update automatically.</p></details>
        {visibleGames.length ? <>
          <SpoilerGate scope={`summary:${team.key}:${season}:${seasonType}`} label="season totals"><div className="summary" aria-label="Filtered games">
            <div><span>Record</span><strong>{!partial && summary.played ? summary.record : '—'}</strong></div>
            <div><span>Scored</span><strong>{!partial && summary.played ? summary.scored : '—'}</strong></div>
            <div><span>Allowed</span><strong>{!partial && summary.played ? summary.allowed : '—'}</strong></div>
            <div><span>Diff</span><strong>{!partial && summary.played ? signed(summary.differential) : '—'}</strong></div>
          </div>
          {team.league === 'nhl' ? <small className="heat-note">Losses include overtime and shootouts.</small> : null}
          </SpoilerGate>
          {heatmap ? <>
            <Heatmap games={visibleGames} team={team} partial={partial} selectedId={selectedId} onSelect={pick} />
            {selected && <section className="heat-detail" aria-label="Selected game" tabIndex={-1} ref={detail}>
              <button className="text-button" onClick={() => jump(sourceTile)}><ArrowUp aria-hidden="true" size={16} />Back to heatmap</button>
              <GameCard key={selectedId} game={selected} team={team} defaultOpen />
            </section>}
          </>
            : ordered.map((game, index) => <div key={gameKey(team, game)}>{index === 0 || monthKey(game.date) !== monthKey(ordered[index - 1].date) ? <div className="month">{monthKey(game.date)}</div> : null}<GameCard game={game} team={team} /></div>)}
        </> : <div className="state">No games match these filters. Try another opponent or clear the filters.</div>}
      </>}
    </Async>
  </Panel>
  </div>
}

function Heatmap({ games, team, partial, selectedId, onSelect }) {
  const breaks = BREAKS[team.sport]
  const levels = breaks.map((end, index) => {
    const start = index ? breaks[index - 1] + 1 : 1
    return end === start ? end : `${start}–${end}`
  }).concat(`${breaks.at(-1) + 1}+`)
  return <div className="heatmap">
    <div className="heat-legend" role="group" aria-label="Winning and losing margins">
      <div>
        <strong>Game margins</strong>
        <span>Pick a tile for game details. Darker shades mean bigger margins.</span>
      </div>
      <div className="heat-ranges">
        {['Win', 'Loss'].map((name, index) => <div key={name}>
          <span>{name}</span>
          {levels.map((range, level) => <b key={level} className={index ? 'l' : 'w'} data-level={level}>{range}</b>)}
        </div>)}
      </div>
    </div>
    <div className="heat-months">
      {groupedMonths(games).map(({ label, games: entries }, i) =>
        <HeatMonth key={label} month={label} games={entries} team={team} breaks={breaks} partial={partial}
          selectedId={selectedId} onSelect={onSelect} index={i} />)}
    </div>
    <small className="heat-note">○ Upcoming · 0 Tie · ? Hidden · — No result</small>
  </div>
}

function tileResult(game, visible, breaks) {
  if (!visible) return { label: 'Result hidden', value: '?', kind: 'hidden' }
  if (isCancelled(game)) return { label: game.detail, value: '—' }
  if (game.state === 'in') return { label: 'Live', value: 'Live', kind: 'live' }
  if (!game.completed) return { label: game.timeTbd ? 'Time TBD' : formatTime(game.date) || 'Upcoming', value: '○' }
  if (!game.result || game.ourScore == null || game.theirScore == null) return { label: 'No result', value: '—' }
  const diff = Number(game.ourScore) - Number(game.theirScore)
  return {
    value: signed(diff), kind: game.result.toLowerCase(),
    label: `${game.result} ${game.ourScore}–${game.theirScore}`,
    level: breaks.filter(end => Math.abs(diff) > end).length,
  }
}

function HeatMonth({ games, month, index, team, breaks, partial, selectedId, onSelect }) {
  const fan = useFan()
  const [hover, setHover] = useState(null)
  const tiles = games.map(game => {
    const key = gameKey(team, game)
    const result = tileResult(game, fan.visible(key), breaks)
    const label = `${formatDate(game.date)} ${game.home ? 'vs' : 'at'} ${game.opponent.name} · ${result.label}`
    return { key, game, result, label }
  })
  const active = tiles.find(tile => tile.key === hover) ?? tiles.find(tile => tile.key === selectedId)
  const summary = !partial && !fan.spoiler ? seasonSummary(games) : null
  const move = (event, i) => {
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tiles.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    event.currentTarget.parentElement.children[next]?.focus()
  }
  return <section className="heat-month" aria-label={month}>
    <header>
      <h3>{month}</h3>
      {summary?.played ? <strong>{summary.record}</strong> : null}
    </header>
    <div className="heat-focus">{active?.label ?? `${games.length} ${games.length === 1 ? 'game' : 'games'}`}</div>
    <div className="heat-grid" onMouseLeave={() => setHover(null)}>
      {tiles.map(({ game, key, result, label }, i) => <button
        key={key} className={`heat-tile ${result.kind ?? ''}`} data-level={result.level}
        aria-label={label} aria-pressed={selectedId === key} tabIndex={key === (active ?? tiles[0]).key ? 0 : -1}
        onMouseEnter={() => setHover(key)} onFocus={() => setHover(key)} onBlur={() => setHover(null)}
        onKeyDown={event => move(event, i)} onClick={event => onSelect(key, event.currentTarget)}
        style={{ animationDelay: Math.min(350, index * 35 + i * 10) + 'ms' }}
      >
        <span>{game.opponent.abbr || game.opponent.name.slice(0, 3)}</span>
        <b>{result.value}</b>
      </button>)}
    </div>
  </section>
}
