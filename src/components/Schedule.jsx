import { Fragment, memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, CalendarDays, CalendarPlus, ChevronDown, Image, RotateCcw, SlidersHorizontal, Ticket } from 'lucide-react'
import { getSchedule, getScoreboard } from '../api.js'
import { scheduleEvents, recordFromGames, scoreboardScores, withLiveScores } from '../espn.js'
import { formatDate, formatTime, isSameDay, monthKey } from '../format.js'
import { currentSeasonFor, seasonLabel } from '../seasons.js'
import { useAsync } from '../useAsync.js'
import { useLivePoll } from '../useLivePoll.js'
import { calendarSchedule, downloadCalendar, downloadSchedule, groupedMonths, initialOpenMonths, reconcileOpenMonths } from '../scheduleTools.js'
import { gameLink } from '../urlState.js'
import { copyText } from '../share.js'
import { useFan, SpoilerGate } from '../FanContext.jsx'
import { filterGames, gameKey, seasonSummary } from '../fan.js'
import { isPartialSchedule } from '../coverage.js'
import { calendarGames, downloadCalendar as exportCalendar } from '../calendar.js'
import { useGameStart } from '../useSchedule.js'
import { TicketEditor } from './GameCard.jsx'
import { ScheduleFilters, DEFAULT_FILTERS, activeFilterCount } from './ScheduleFilters.jsx'
import { previewDetails } from '../gameDay.js'
import { Async, Panel } from './ui.jsx'
import { LiveGameCenter } from './LiveGameCenter.jsx'
import { Venue } from './Venue.jsx'
import { GamePoster } from './GamePoster.jsx'
import { VideoLinks } from './VideoLinks.jsx'
import { ScheduleMargins } from './ScheduleMargins.jsx'
import { OddsDisclosure } from './BettingOdds.jsx'
import '../schedule-view.css'

export function Schedule({ team, season, seasonType, onSeasonTypeChange, gameId, onGameChange }) {
  const { spoiler } = useFan()
  // A current-season visitor normally wants the latest result or next fixture,
  // not an October game at the bottom of a long list. Older seasons remain a
  // chronological archive by default.
  const [newestFirst, setNewestFirst] = useState(
    () => Number(season) === Number(currentSeasonFor(team)),
  )
  const state = useAsync(
    ({ fresh }) => getSchedule(team, season, seasonType, { fresh }),
    [team.key, season, seasonType],
  )

  // Hoisted out of the render prop below: hooks can't run in there, and this is
  // also the normalizer that used to run twice on every render.
  const scheduled = useMemo(
    () => scheduleEvents(state.data, team.espnId),
    [state.data, team.espnId],
  )

  // `state === 'in'` can only be true for the current season, so no season
  // guard is needed here.
  const anyLive = scheduled.some((g) => g.state === 'in')

  // The schedule payload leaves the score out entirely while a game is being
  // played, so a running score has to come from the league scoreboard and be
  // laid over the top. Only fetched while something is actually live.
  const live = useAsync(
    ({ fresh }) => (anyLive ? getScoreboard(team, { fresh }) : Promise.resolve(null)),
    [team.key, anyLive],
  )
  useLivePoll(live.refresh, anyLive)

  const withScores = useMemo(
    () => withLiveScores(scheduled, scoreboardScores(live.data)),
    [scheduled, live.data],
  )
  useGameStart(state.refresh, withScores)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const filtered = useMemo(() => filterGames(withScores, filters), [withScores, filters])
  const exportable = calendarGames(filtered)
  const partial = isPartialSchedule(team, season)
  const hasUpcomingCalendar = useMemo(() => Boolean(calendarSchedule(withScores, team)), [team, withScores])

  // Chronological reads like a fixture list; newest-first answers "what just
  // happened?", which is what you want mid-season.
  const games = useMemo(
    () => (newestFirst ? [...filtered].reverse() : filtered),
    [filtered, newestFirst],
  )
  const monthGroups = useMemo(() => groupedMonths(games), [games])
  const [openMonths, setOpenMonths] = useState(new Set())
  const monthStructure = useMemo(() => monthGroups.map((group) => `${group.label}:${group.games.map((game) => game.id ?? game.date).join(',')}`).join('|'), [monthGroups])
  const previousStructure = useRef(null)
  useEffect(() => {
    if (previousStructure.current === monthStructure) return
    const firstLoad = previousStructure.current === null
    previousStructure.current = monthStructure
    setOpenMonths((current) => firstLoad || filters !== DEFAULT_FILTERS ? initialOpenMonths(monthGroups, new Date(), gameId) : reconcileOpenMonths(current, monthGroups))
  }, [gameId, monthGroups, monthStructure, filters])

  useEffect(() => {
    if (!gameId) return
    const group = monthGroups.find((entry) => entry.games.some((game) => String(game.id) === String(gameId)))
    if (group) setOpenMonths((current) => current.has(group.label) ? current : new Set([...current, group.label]))
  }, [gameId, monthGroups])

  const missingSelectedGame = Boolean(
    state.data &&
    gameId &&
    !withScores.some((game) => String(game.id) === String(gameId)),
  )
  const toggleMonth = (label) => setOpenMonths((current) => {
    const next = new Set(current)
    if (next.has(label)) next.delete(label)
    else next.add(label)
    return next
  })

  const types = team.seasonTypes
  const today = games.find(game => isSameDay(game.date))
  const jumpToGame = game => {
    setOpenMonths(current => new Set([...current, monthKey(game.date)]))
    requestAnimationFrame(() => {
      const row = document.getElementById('fixture-' + gameKey(team, game))
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
    })
  }

  return (
    <div className="schedule-view">
    <Panel
      title={<><CalendarDays aria-hidden="true" />{seasonLabel(team, season)} schedule</>}
      aside={
        <div className="panel-controls">
          {hasUpcomingCalendar ? (
            <button
              className="order-toggle schedule-calendar"
              aria-label={`Add ${team.name} upcoming schedule to calendar`}
              onClick={() => downloadSchedule(withScores, team)}
            >
              <CalendarPlus size={17} aria-hidden="true" /> Calendar
            </button>
          ) : null}
          {today ? (
            <button className="order-toggle" onClick={() => jumpToGame(today)}>
              Today
            </button>
          ) : null}
          <button
            className="order-toggle"
            onClick={() => setNewestFirst((v) => !v)}
            aria-pressed={newestFirst}
            title={newestFirst ? 'Showing most recent first' : 'Showing oldest first'}
          >
            {newestFirst ? <ArrowDownWideNarrow size={17} /> : <ArrowUpNarrowWide size={17} />}
            {newestFirst ? 'Newest' : 'Oldest'}
          </button>
          <div className="segmented">
            {types.map((t) => (
              <button
                key={t.id}
                aria-pressed={seasonType === t.id}
                onClick={() => onSeasonTypeChange(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <Async
        state={state}
        what="the schedule"
        isEmpty={() => withScores.length === 0}
        empty={`No ${types.find((t) => t.id === seasonType)?.label.toLowerCase()} games published for ${seasonLabel(team, season)}.`}
      >
        {() => {
          const record = recordFromGames(games)
          const totals = seasonSummary(games)

          return (
            <>
              <details className="schedule-tools-disclosure">
                <summary>
                  <SlidersHorizontal size={16} aria-hidden="true" />Filters &amp; calendar
                  {activeFilterCount(filters) ? <span className="filter-count">{activeFilterCount(filters)} active</span> : null}
                  <span className="schedule-count" role="status">{games.length} of {withScores.length} games</span>
                </summary>
                <ScheduleFilters games={withScores} filters={filters} setFilters={setFilters} />
                <div className="schedule-export-tools">
                  <button className="pixel-button" disabled={!exportable.length} onClick={() => exportCalendar(team, filtered)}>Export {exportable.length} to calendar</button>
                  <details className="schedule-calendar-help"><summary>Calendar export details</summary><p className="micro-note">Downloads include known start times and omit postponed or cancelled games. They do not update automatically.</p></details>
                </div>
              </details>
              {missingSelectedGame ? (
                <div className="note" role="status">
                  Game not found in this schedule.{' '}
                  <button className="text-button" onClick={() => onGameChange(null)}>Back to schedule</button>
                </div>
              ) : null}
              {!games.length ? <div className="state">No games match these filters. Try another opponent or clear the filters.</div> : null}
              {partial ? <p className="note">Partial archive: season totals are unavailable.</p> : null}
              {state.data?.source ? (
                <div className="schedule-source">
                  Verified historical scores from <a href={state.data.sourceUrl} target="_blank" rel="noreferrer">{state.data.source}</a>. ESPN remains the source for current schedules and game files.
                </div>
              ) : null}
              <SpoilerGate scope={`summary:${team.key}:${season}:${seasonType}`} label="season totals">
              <div className="fixture-recap">
              <div className="summary">
                <div>
                  <span>Record</span>
                  <strong>{!partial && record.played ? record.text : '—'}</strong>
                </div>
                <div>
                  <span>Games</span>
                  <strong>{games.length}</strong>
                </div>
                <div>
                  <span>Scored</span>
                  <strong>{!partial && totals.played ? totals.scored : '—'}</strong>
                </div>
                <div>
                  <span>Allowed</span>
                  <strong>{!partial && totals.played ? totals.allowed : '—'}</strong>
                </div>
              </div>
              {!spoiler && <ScheduleMargins games={filtered} onJump={jumpToGame} />}
              </div>
              </SpoilerGate>

              {monthGroups.map((group) => {
                const open = openMonths.has(group.label)
                const groupId = `schedule-month-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
                return (
                  <section className="month-group" key={group.label}>
                    <button className="month month-toggle" aria-expanded={open} aria-controls={groupId} onClick={() => toggleMonth(group.label)}>
                      <span>{group.label}</span>
                      <span>{group.games.length} {group.games.length === 1 ? 'game' : 'games'} <ChevronDown aria-hidden="true" size={18} /></span>
                    </button>
                    <div id={groupId} hidden={!open}>
                      {open ? group.games.map((g) => (
                        <GameRow key={g.id ?? `${g.date}-${g.opponent.abbr}`} game={g} team={team} selected={String(g.id) === String(gameId)} onGameChange={onGameChange} />
                      )) : null}
                    </div>
                  </section>
                )
              })}
            </>
          )
        }}
      </Async>
    </Panel>
    </div>
  )
}

/**
 * Memoised because of the live poll: a refresh every thirty seconds would
 * otherwise rebuild all 165 rows to change one score. `withLiveScores` keeps
 * object identity for games it didn't touch, so only the game actually being
 * played re-renders.
 */
const GameRow = memo(function GameRow({ game, team, selected, onGameChange }) {
  const fan = useFan()
  const ticketKey = gameKey(team, game)
  const visible = fan.visible(ticketKey)
  const [editing, setEditing] = useState(false)
  const [replaying, setReplaying] = useState(false)
  const [poster, setPoster] = useState(false)
  const panelId = useId()
  const [copyStatus, setCopyStatus] = useState('idle')
  const copyRequest = useRef(0)
  useEffect(() => () => {
    copyRequest.current += 1
  }, [])
  const rowRef = useRef(null)
  const isPlayed = game.completed || game.state === 'in'
  const hideTicketMemory = !visible && isPlayed && Boolean(fan.tickets[ticketKey])
  const hasBoxscore = game.hasBoxscore !== false && isPlayed
  const preview = !game.completed && game.state !== 'in' && game.state !== 'post' ? previewDetails(game, team) : null
  const canExpand = Boolean(game.id && (hasBoxscore || preview))
  const open = canExpand && selected
  const canCalendar = Boolean(preview?.canCalendar)
  useEffect(() => {
    if (selected) rowRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
  }, [selected])
  const copyGameLink = async () => {
    const link = gameLink(window.location.href, game.id)
    if (!link) return setCopyStatus('failed')
    const request = ++copyRequest.current
    setCopyStatus('idle')
    const result = await copyText(link, {}, () => request === copyRequest.current)
    if (request === copyRequest.current && result) setCopyStatus(result)
  }
  const copied = copyStatus === 'copied'
  const copyLabel = copied
    ? 'Game link copied'
    : copyStatus === 'manual' ? 'Game link opened for manual copy'
      : copyStatus === 'failed' ? 'Could not copy game link' : 'Copy game link'

  // Kept as parts rather than a joined string so the venue can carry its own
  // hover card; away grounds fall back to plain text inside <Venue>.
  const sub = [
    game.week ? `Week ${game.week}` : null,
    visible ? game.note : null,
    game.venue ? <Venue key="venue" name={game.venue} /> : null,
    game.broadcast,
  ].filter(Boolean)

  return (
    <>
    <div id={'fixture-' + ticketKey} tabIndex={-1} ref={rowRef} className={`game${isSameDay(game.date) ? ' today' : ''}${open ? ' is-open' : ''}`}>
      <div className="g-date">
        {formatDate(game.date)}
        <small>{game.completed ? 'Final' : game.timeTbd ? 'Time TBD' : formatTime(game.date)}</small>
      </div>

      {game.opponent.logo ? (
        <img className="g-logo" src={game.opponent.logo} alt="" loading="lazy" />
      ) : (
        <div className="g-logo" />
      )}

      <div className="g-opp">
        <div className="name">
          <span style={{ color: 'var(--dim)' }}>{game.home ? 'vs' : '@'}</span>{' '}
          {game.opponent.name}
        </div>
        {sub.length ? (
          <div className="sub">
            {sub.map((part, i) => (
              <Fragment key={i}>
                {i ? ' · ' : null}
                {part}
              </Fragment>
            ))}
          </div>
        ) : null}
      </div>

      <div className="g-result">
        {!visible && (game.completed || game.state === 'in') ? (
          <button className="pixel-button" onClick={() => fan.reveal(ticketKey)}>Reveal score</button>
        ) : game.state === 'in' ? (
          <>
            <span className="livedot">● {game.detail ?? 'Live'}</span>
            <span className="score">
              {game.ourScore ?? '—'}–{game.theirScore ?? '—'}
            </span>
          </>
        ) : game.completed ? (
          <>
            {game.result ? (
              <span className={`badge ${game.result.toLowerCase()}`}>{game.result}</span>
            ) : null}
            <span className="score">
              {game.ourScore ?? '—'}–{game.theirScore ?? '—'}
            </span>
            {game.record ? (
              <span style={{ color: 'var(--dim)', fontSize: 11.5 }}>{game.record}</span>
            ) : null}
          </>
        ) : (
          <>
            <span className="upcoming">{preview?.status}</span>
            {canCalendar ? (
              <button className="calendar-button" onClick={() => downloadCalendar(game, team)} title="Download calendar event">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 11h18M12 14v5M9.5 16.5h5" /></svg>
                <span className="sr-only">Add {team.name} {game.home ? 'vs' : 'at'} {game.opponent.name} to calendar</span>
              </button>
            ) : null}
          </>
        )}
      </div>

      {/* Its own control rather than making the row a button: the row already
          contains the venue's hover card, and buttons can't nest. */}
      {canExpand ? (
        <button
          className="g-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => { if (!open) fan.reveal(ticketKey); onGameChange(open ? null : String(game.id)) }}
        >
          <ChevronDown size={20} aria-hidden="true" />
          <span className="sr-only">
            {open ? 'Hide' : 'Show'} {hasBoxscore ? 'boxscore' : 'game preview'} for {game.home ? 'vs' : '@'} {game.opponent.name}
          </span>
        </button>
      ) : (
        <span className="g-toggle is-empty" aria-hidden="true" />
      )}
    </div>

    <div className="game-actions schedule-ticket-actions">
      {!hideTicketMemory && (
        <button className="text-button" aria-expanded={editing} onClick={() => setEditing((value) => !value)}>
          <Ticket size={15} aria-hidden="true" />
          {fan.tickets[ticketKey] ? '★ Edit ticket' : <><span className="sr-only">+ </span>Collect ticket</>}
        </button>
      )}
      <button className="text-button" onClick={() => setPoster(true)}><Image size={15} aria-hidden="true" />Make poster</button>
      {game.completed && hasBoxscore ? <button className="text-button" onClick={() => setReplaying(true)}><RotateCcw size={15} aria-hidden="true" />Relive game</button> : null}
      <VideoLinks team={team} game={game} />
    </div>
    {poster ? <GamePoster team={team} game={game} onClose={() => setPoster(false)} /> : null}
    {replaying ? <LiveGameCenter key={`replay-${game.id}`} team={team} eventId={game.id} initialMode="replay" onClose={() => setReplaying(false)} /> : null}
    {editing && !hideTicketMemory ? <TicketEditor team={team} game={game} onClose={() => setEditing(false)} /> : null}
    {open && !replaying ? (
      <div id={panelId} className="game-detail-reveal">
        <div className="game-detail-tools">
          <span>Shareable game details</span>
          <button className="game-link-button" onClick={copyGameLink} aria-label={copyLabel}>
            {copied ? '✓ Copied' : copyStatus === 'manual' ? 'Copy shown' : copyStatus === 'failed' ? 'Try again' : '↗ Copy link'}
          </button>
        </div>
        {hasBoxscore ? <SpoilerGate scope={ticketKey} label="boxscore"><LiveGameCenter team={team} eventId={game.id} live={game.state === 'in'} /></SpoilerGate> : (
          <section className="game-preview" aria-label="Game preview">
            <h3>{preview.matchup}</h3>
            <p>{preview.dateTime} · Chicago time</p>
            {preview.status ? <p>{preview.status}</p> : null}
            <dl>
              <div><dt>Venue</dt><dd>{preview.venue}</dd></div>
              <div><dt>Broadcast</dt><dd>{preview.broadcast}</dd></div>
            </dl>
            <p className="preview-note">Broadcast listed by the provider; availability and local restrictions may vary.</p>
            <OddsDisclosure team={team} game={game} />
            {canCalendar ? <button className="order-toggle" onClick={() => downloadCalendar(game, team)}>Add this game to calendar</button> : null}
          </section>
        )}
      </div>
    ) : null}
    </>
  )
})
