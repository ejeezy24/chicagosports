import { lazy, Suspense, useId, useMemo } from 'react'
import {
  ArrowRight, ChevronRight, CircleHelp, Crosshair, History, Split, TrendingUp,
} from 'lucide-react'
import { analyzeSeason, closeGameMargin } from '../analytics.js'
import { isPartialSchedule } from '../coverage.js'
import { formatDate, formatTime } from '../format.js'
import { snapshotFor, snapshotDate } from '../resultsSnapshot.js'
import { seasonLabel } from '../seasons.js'
import { useLivePoll } from '../useLivePoll.js'
import { useSchedule } from '../useSchedule.js'
import { PerformanceChart, ScoringChart } from './AnalyticsCharts.jsx'
import { ErrorState, Loading } from './ui.jsx'
import { isUpcoming } from '../odds.js'

const BearsImpact = lazy(() => import('./BearsImpact.jsx'))
const PassingLab = lazy(() => import('./PassingLab.jsx'))
const BearsDetails = lazy(() => import('./BearsDetails.jsx'))

const rate = value => value.toFixed(3).replace(/^0/, '')
const signed = value => (Number(value) > 0 ? '+' : '') + value
const resultLabel = { W: 'Win', L: 'Loss', T: 'Tie' }
const scoringUnit = { mlb: 'Run', nfl: 'Point', nba: 'Point', nhl: 'Goal' }

function Sparkline({ values, label }) {
  const id = useId()
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const points = values.map((value, index) => {
    const y = max === min ? 24 : 44 - 39 * (value - min) / (max - min)
    return (index * 100 / (values.length - 1)).toFixed(2) + ',' + y.toFixed(2)
  }).join(' ')
  return <svg viewBox="0 0 100 52" className="kpi-spark" role="img" aria-label={label}>
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="currentColor" stopOpacity=".24" />
        <stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
      </linearGradient>
    </defs>
    <polygon points={points + ' 100,52 0,52'} fill={'url(#' + id + ')'} />
    <polyline points={points} stroke="currentColor" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" fill="none" vectorEffect="non-scaling-stroke" />
  </svg>
}

function ExpectedRing({ value }) {
  return <div className="expected-ring" title={(value * 100).toFixed(1) + '% expected win rate'}>
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="none" stroke="#eae7ff" strokeWidth="6" />
      <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round"
        pathLength="100" strokeDasharray={value * 100 + ' 100'} transform="rotate(-90 32 32)" />
    </svg>
    <Crosshair size={24} strokeWidth={1.75} />
  </div>
}

function StatCards({ stats, unit, onGame }) {
  const recent = stats.games.slice(-10)
  const winGap = stats.wins + stats.ties / 2 - stats.expectedWins
  const gapText = Math.abs(winGap) < .05 ? 'On expectation' : Math.abs(winGap).toFixed(1) + (winGap > 0 ? ' above expected' : ' below expected')
  const streak = resultLabel[stats.streak[0]] + ' streak'
  // Sample season-to-date values at evenly spaced games for the small plots.
  const steps = Math.min(32, stats.played)
  const sample = Array.from({ length: steps }, (_, i) => stats.series[Math.round(i * (stats.played - 1) / Math.max(1, steps - 1))])
  return <div className="analytics-metrics">
    <section className="analytics-card kpi-record" data-long={stats.record.length > 6}>
      <h3>Season record</h3>
      <strong>{stats.record}</strong>
      <small>{rate(stats.winPct)} win pct</small>
      <Sparkline values={sample.map(d => d.net)} label="Season wins minus losses" />
    </section>
    <section className={'analytics-card kpi-margin' + (stats.differential < 0 ? ' is-negative' : '')}>
      <h3>{unit} differential</h3>
      <strong>{signed(stats.differential)}</strong>
      <small>{signed((stats.differential / stats.played).toFixed(2))} per game</small>
      <Sparkline values={sample.map(d => d.differential)} label={'Cumulative ' + unit.toLowerCase() + ' differential'} />
    </section>
    <section className="analytics-card kpi-expectation">
      <h3>Expected wins
        <button aria-label="How expected wins are calculated" aria-controls="stat-notes"
          onClick={() => {
            const notes = document.getElementById('stat-notes')
            notes.open = true
            notes.querySelector('summary').focus()
            notes.scrollIntoView({ block: 'center' })
          }}>
          <CircleHelp size={15} />
        </button>
      </h3>
      <strong>{stats.expectedWins.toFixed(1)}</strong>
      <small>{gapText}</small>
      <ExpectedRing value={stats.expectedWins / stats.played} />
    </section>
    <section className="analytics-card kpi-recent">
      <h3>Last {recent.length} {recent.length === 1 ? 'game' : 'games'}</h3>
      <div className="last-run" data-long={stats.lastTenRecord.length > 5}>
        <strong>{stats.lastTenRecord}</strong>
        <span className={'form-streak form-' + stats.streak[0]} title={streak + ' · ' + stats.streak.slice(1)}>{stats.streak} streak</span>
      </div>
      <div className="form-sequence">
        {recent.map((game, i) => {
          const text = formatDate(game.date) + ' · ' + game.opponent.name + ' · ' + game.result + ' ' + game.ourScore + '–' + game.theirScore
          return <button key={game.id} style={{ '--step': i }} className={'form-' + game.result} title={text} aria-label={text} onClick={() => onGame(game)}>{game.result}</button>
        })}
      </div>
    </section>
  </div>
}

function Results({ games, onGame, onTab }) {
  return <section className="analytics-card summary-card">
    <div className="analytics-head">
      <h3><History />Recent results</h3>
      <button className="analytics-link" onClick={() => onTab('schedule')}>Full schedule <ArrowRight size={15} /></button>
    </div>
    {games.slice(-5).reverse().map(game => (
      <button className="recent-result" key={game.id} onClick={() => onGame(game)}>
        <time dateTime={game.date}>{formatDate(game.date)}</time>
        <span className="result-club">
          {game.opponent.logo && <img alt="" width="30" height="30" loading="lazy" src={game.opponent.logo}
            onError={event => { event.currentTarget.hidden = true }} />}
          <small>{game.neutral || game.home ? 'vs' : '@'}</small> {game.opponent.name}
        </span>
        <b className={'form-' + game.result}>{game.result}</b>
        <strong>{game.ourScore}–{game.theirScore}</strong>
        <ChevronRight size={16} />
      </button>
    ))}
  </section>
}

function Splits({ stats, onTab }) {
  return <section className="analytics-card summary-card">
    <div className="analytics-head">
      <h3><Split />Team splits</h3>
      <button className="analytics-link" onClick={() => onTab('stats')}>All stats <ArrowRight size={15} /></button>
    </div>
    <div className="split-row split-label"><span>Split</span><span>Record</span><span>Win pct</span><span>Diff</span></div>
    {stats.splits.map(split => <div className="split-row" key={split.label}>
      <span>{split.label}</span>
      <span>{split.played ? split.record : '—'}</span>
      <span>
        <i><i style={{ width: (100 * split.winPct) + '%' }} /></i>
        {split.played ? rate(split.winPct) : '—'}
      </span>
      <b className={split.differential < 0 ? 'negative' : 'positive'}>{split.played ? signed(split.differential) : '—'}</b>
    </div>)}
  </section>
}

function StatNotes({ team, stats, unit, season }) {
  const margin = closeGameMargin(team)
  const name = unit.toLowerCase()
  return <details className="stat-notes" id="stat-notes">
    <summary>How these stats work</summary>
    <p>{team.name} scored {stats.scored.toLocaleString()} {name}s and allowed {stats.allowed.toLocaleString()} in {stats.played} regular-season games in {seasonLabel(team, season)}. Only finals with both scores count. Ties count as half a win for win percentage.</p>
    <p><b>Expected wins</b> estimate how often the team would win given its scoring totals. Raise each total to the power of {stats.exponent}, divide the scoring result by the sum of both results, then multiply by games played. This Pythagorean estimate describes games already played.</p>
    <p><b>Games over .500</b> is wins minus losses. The dashed line shows the equivalent for expected wins at each game. Changing the range zooms in while retaining the season totals.</p>
    <p><b>Close games</b> ended within {margin} {name}{margin > 1 ? 's' : ''}. Neutral venues are separate from home and away splits.
      {team.league === 'nhl' && ' Overtime and shootout losses count as losses for win percentage and games over .500. Modern records show them separately.'}
    </p>
  </details>
}

export function Overview({ team, season, onTab, onGame }) {
  const { games, state } = useSchedule(team, season)
  useLivePoll(state.refresh, games.some(game => game.state === 'in'))
  const snapshotGames = useMemo(() => snapshotFor(team, season), [team, season])
  // Snapshots bridge loading, errors, and an unexpected empty live response
  // when this exact club and season already has saved completed games.
  const liveEmptyWithSnapshot = !state.loading && !state.error && games.length === 0 && snapshotGames.length > 0
  const saved = state.loading || !!state.error || liveEmptyWithSnapshot
  const stats = useMemo(() => analyzeSeason(team, saved ? snapshotGames : games, season), [team, season, games, saved, snapshotGames])
  const unit = scoringUnit[team.league]
  const wrongYear = !stats && games.some(game => game.season != null && Number(game.season) !== season)
  if (isPartialSchedule(team, season) || wrongYear) return <div className="analytics-card no-analytics">
    <h3>Partial season archive</h3>
    <p>The feed is missing one or more game files for this season. Season totals would be misleading.</p>
    <button className="analytics-link" onClick={() => onTab('archive')}>Explore the archive <ArrowRight size={16} /></button>
  </div>
  if (!stats && state.loading) return <div className="analytics-card"><Loading rows={6} /></div>
  if (!stats && state.error) return <ErrorState error={state.error} what="season analytics" onRetry={state.retry} />
  const upcoming = games.filter(g => (g.season == null || Number(g.season) === season) && isUpcoming(g))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0]
  const nextUp = upcoming && (
    <section className="analytics-card summary-card next-up-card" aria-label="Next game">
      <div className="analytics-head">
        <h3>Next up</h3>
        <button className="analytics-link" onClick={() => onGame(upcoming)}>Game preview &amp; odds <ArrowRight size={15} /></button>
      </div>
      <p>
        <strong>{upcoming.home ? 'vs' : '@'} {upcoming.opponent?.name ?? 'TBD'}</strong>
        {' · '}{formatDate(upcoming.date)}
        {upcoming.timeTbd ? ' · Time TBD' : ` · ${formatTime(upcoming.date)}`}
        {upcoming.broadcast ? ` · ${upcoming.broadcast}` : ''}
      </p>
    </section>
  )
  if (!stats) return <div className="analytics">
    {nextUp}
    <div className="analytics-card no-analytics">
      <TrendingUp size={28} />
      <h3>No completed games with scores for {seasonLabel(team, season)}</h3>
      <button className="analytics-link" onClick={() => onTab('schedule')}>View schedule <ArrowRight size={16} /></button>
    </div>
  </div>
  return <div className="analytics">
    <StatCards stats={stats} unit={unit} onGame={onGame} />
    <div className="analytics-grid">
      {nextUp}
      {team.key === 'bears' && <Suspense fallback={null}>
        <PassingLab games={stats.games} season={season} />
      </Suspense>}
      {team.key === 'bears' && [2025, 2026].includes(season) && <Suspense fallback={null}>
        <BearsImpact games={stats.games} season={season} />
      </Suspense>}
      <PerformanceChart series={stats.series} onGame={onGame} />
      <ScoringChart games={stats.games} unit={unit} />
      {team.key === 'bears' && <Suspense fallback={null}>
        <BearsDetails games={stats.games} season={season} onGame={onGame} />
      </Suspense>}
      <Results games={stats.games} onGame={onGame} onTab={onTab} />
      <Splits stats={stats} onTab={onTab} />
    </div>
    <div className="analytics-source">
      <span>{seasonLabel(team, season)} regular season · {stats.played} {stats.played === 1 ? 'game' : 'games'} through {formatDate(stats.games.at(-1).date)}</span>
      {saved && <span role="status">{liveEmptyWithSnapshot ? 'Live schedule returned no games; showing saved results' : 'Saved results'} · captured {formatDate(snapshotDate, { withYear: true })} · through {formatDate(stats.games.at(-1).date)}</span>}
      {(state.error || state.refreshError || liveEmptyWithSnapshot) && <button className="analytics-link" onClick={state.refresh}>Refresh results</button>}
    </div>
    <StatNotes stats={stats} team={team} unit={unit} season={season} />
  </div>
}
