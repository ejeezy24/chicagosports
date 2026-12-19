import { useMemo, useState } from 'react'
import { ArrowLeftRight, ChevronDown, Scale } from 'lucide-react'
import { getSchedule, getTeamStats } from '../api.js'
import { closeGameMargin } from '../analytics.js'
import { leagueClubs } from '../leagueClubs.js'
import { snapshotFor } from '../resultsSnapshot.js'
import { seasonLabel } from '../seasons.js'
import { comparisonFinals, comparisonMetrics, comparisonSample } from '../teamComparison.js'
import { compareCategory, comparisonCategories, validTeamFeed } from '../teamStatComparison.js'
import { useAsync } from '../useAsync.js'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { ClubLogo } from './ClubLogo.jsx'
import { MarginDistribution } from './MarginDistribution.jsx'
import '../team-comparison.css'

const rival = { bears: 'GB', bulls: 'DET', cubs: 'STL', whitesox: 'CHC', blackhawks: 'STL' }
const ranges = { 0: 'Full season', 5: 'Last 5', 10: 'Last 10' }

function useComparisonClub(club, season, range, homeSchedule) {
  const remote = useAsync(async ({ fresh }) => {
    if (homeSchedule) return null
    const payload = await getSchedule(club, season, 2, { fresh })
    return { key: club.key, payload }
  }, [club.key, season])
  const state = homeSchedule ?? remote
  const payload = homeSchedule ? state.data : remote.data?.key === club.key ? remote.data.payload : null
  const games = useMemo(() => state.error ? snapshotFor(club, season) :
    comparisonFinals(club, season, payload), [club, season, payload, state.error])
  const stats = useMemo(() => comparisonSample(club, games, season, range), [club, games, range, season])
  return { club, stats, loading: state.loading, error: state.error, retry: state.retry, source: payload?.source }
}

function ClubPicker({ side, choices, result, onChange }) {
  const { club, stats, loading, error } = result
  return <label className="club-compare-pick" data-side={side}>
    <ClubLogo src={club.logo} abbreviation={club.abbr} />
    <span className="club-compare-name">
      <b>{club.name}</b><b>{club.short}</b><ChevronDown size={18} aria-hidden="true" />
    </span>
    <span className="club-compare-record">
      {stats ? <><strong>{stats.record}</strong> {stats.played} {stats.played === 1 ? 'game' : 'games'}</>
        : loading ? 'Loading…' : error ? 'Unavailable' : 'No finals'}
    </span>
    <select aria-label={'Team ' + side} value={club.key} onChange={event => onChange(event.target.value)}>
      {choices.map(option => <option key={option.key} value={option.key}>{option.name}</option>)}
    </select>
  </label>
}

function MetricBars({ metrics, results }) {
  return <ChartSurface className="club-compare-chart" role="group" aria-label="Regular-season team comparison">
      {metrics.map(({ label, values, scale, format }, i) => <div className="club-compare-row" key={label}
        style={{ '--delay': i * 54 + 'ms' }}>
        <span>{label}</span>
        {values.map((n, index) => <div className="club-compare-value" key={index}>
          <b><span className="sr-only">{results[index].club.name} </span>{n == null ? '—' : format(n)}</b>
          <div aria-hidden="true"><i style={{ width: Math.max(0, Math.min(100, 100 * (n ?? 0) / scale)) + '%' }} /></div>
        </div>)}
      </div>)}
    </ChartSurface>
}

function CategoryComparison({ team, results, season, category, totals }) {
  // Mounted only for a sport category and keyed by the unordered pair.
  // Swapping sides, changing categories or toggling units reuses both feeds.
  const { data, loading, error, retry } = useAsync(async () => {
    const entries = await Promise.all(results.map(async ({ club }) => {
      const payload = await getTeamStats(club, season)
      return [club.key, validTeamFeed(payload, club, season) ? payload : null]
    }))
    return new Map(entries)
  }, [season])
  if (loading) return <div className="club-compare-status" role="status">Loading {category.toLowerCase()} stats…</div>
  if (error) return <div className="club-compare-status" role="status">
    <span>Could not load ESPN team stats. <button className="analytics-link" onClick={retry}>Retry team stats</button></span>
  </div>
  const payloads = results.map(({ club }) => data.get(club.key))
  const { metrics, games } = compareCategory(team.league, category, payloads, !totals)
  if (!metrics.length) return <div className="club-compare-status" role="status">
    No matching {category.toLowerCase()} stats for both teams in {seasonLabel(team, season)}.
    {!totals && compareCategory(team.league, category, payloads, false).metrics.length
      ? ' Choose Totals to compare counts without a game count.' : ' Choose another category, team or season.'}
  </div>
  return <>
    <MetricBars key={category} metrics={metrics} results={results} />
    <p className="compare-caption">ESPN · Full regular season · {results.map(({ club }, i) =>
      club.abbr + ' ' + (games[i] ? games[i] + (games[i] === 1 ? ' game' : ' games') : 'game count unavailable')).join(' · ')}.
      {totals ? ' Counts are season totals.' : ' Counts use each team’s games played.'} Rates and averages keep their original units.
      {results.some(({ stats }, i) => stats && games[i] && games[i] !== stats.played) && ' The schedule records above cover a different number of games.'}
    </p>
  </>
}

function ComparisonBars({ team, results, totals }) {
  const samples = results.map(result => result.stats)
  const metrics = comparisonMetrics(team, samples, totals)
  const unit = team.league === 'mlb' ? 'run' : team.league === 'nhl' ? 'goal' : 'point'
  const threshold = closeGameMargin(team)
  const close = threshold + ' ' + unit + (threshold > 1 ? 's' : '')
  return <>
    <MetricBars metrics={metrics} results={results} />
    <div className="club-compare-diff">
      <span>{totals ? 'Total differential' : 'Margin per game'}</span>
      {samples.map((stats, index) => {
        const margin = totals ? stats.differential : stats.differential / stats.played
        return <b key={index}><span className="sr-only">{results[index].club.name} </span>
          {margin > 0 && '+'}{totals ? margin.toLocaleString('en-US') : margin.toFixed(2)}</b>
      })}
    </div>
    <MarginDistribution results={results} unit={unit} />
    <p className="compare-caption">Regular-season finals only. Close games finish within {close}. Expected win rate uses scoring totals and a Pythagorean exponent of {samples[0].exponent}.
      {samples.some(stats => stats.ties > 0) && ' Ties count as half a win.'}
      {team.league === 'nhl' && ' Win rates count overtime losses as losses.'}
      {results.some(result => result.source) && ' ' + results.find(result => result.source).source + '.'}
    </p>
  </>
}

export function TeamComparison({ team, season, schedule }) {
  const choices = leagueClubs(team)
  const [pair, setPair] = useState(() => [
    choices.find(option => option.key === team.key),
    choices.find(option => option.abbr === rival[team.key]),
  ])
  const [totals, setTotals] = useState(false)
  const [range, setRange] = useState(0)
  const [category, setCategory] = useState('Results')
  const isResults = category === 'Results'
  const sampleRange = isResults ? range : 0
  // Keep requests attached to their clubs when swapping left and right.
  const [a, b] = [...pair].sort((one, two) => one.key.localeCompare(two.key))
  const first = useComparisonClub(a, season, sampleRange, a.key === team.key ? schedule : null)
  const second = useComparisonClub(b, season, sampleRange, b.key === team.key ? schedule : null)
  const results = a === pair[0] ? [first, second] : [second, first]
  const ready = results.every(result => result.stats)
  const swap = () => setPair(([left, right]) => [right, left])
  const choose = (side, key) => {
    if (pair[1 - side].key === key) return swap()
    const changed = [...pair]
    changed[side] = choices.find(option => option.key === key)
    setPair(changed)
  }

  return <section aria-label="Compare teams" className="analytics-card chart-card club-compare">
    <div className="analytics-head">
      <div className="club-compare-title">
        <h3><Scale aria-hidden="true" />Compare teams</h3>
        <span>{team.leagueLabel} · {seasonLabel(team, season)}</span>
      </div>
      <div className="club-compare-tools">
        <label className="chart-select club-compare-category">
          <span>Category</span>{category}<ChevronDown size={15} aria-hidden="true" />
          <select aria-label="Comparison category" value={category} onChange={event => setCategory(event.target.value)}>
            {['Results', ...comparisonCategories(team.league)].map(label => <option key={label}>{label}</option>)}
          </select>
        </label>
        <label className="chart-select" data-disabled={!isResults}>{ranges[sampleRange]}{isResults && <ChevronDown size={15} aria-hidden="true" />}
          <select aria-label="Comparison range" disabled={!isResults} value={sampleRange} onChange={event => setRange(Number(event.target.value))}>
            {Object.entries(ranges).map(([n, label]) => <option key={n} value={n}>{label}</option>)}
          </select>
        </label>
        <div role="group" aria-label="Scoring format">
          <button aria-pressed={!totals} onClick={() => setTotals(false)}>Per game</button>
          <button aria-pressed={totals} onClick={() => setTotals(true)}>Totals</button>
        </div>
      </div>
    </div>
    <div className="club-compare-banner">
      <ClubPicker side="A" result={results[0]} choices={choices} onChange={key => choose(0, key)} />
      <button className="club-compare-swap" aria-label="Swap teams" onClick={swap}><ArrowLeftRight size={19} /></button>
      <ClubPicker side="B" result={results[1]} choices={choices} onChange={key => choose(1, key)} />
    </div>
    {isResults ? ready && <ComparisonBars team={team} results={results} totals={totals} /> :
      <CategoryComparison key={a.key + ':' + b.key} team={team} results={results} season={season} category={category} totals={totals} />}
    <div className="club-compare-status" role="status">
      {results.map(({ club, stats, loading, error, retry }) => {
        if (loading) return <span key={club.key}>Loading {club.short} results…</span>
        if (error) return <span key={club.key}>{stats ? 'Showing saved results for ' : 'Could not load results for '}{club.name}. <button className="analytics-link" onClick={retry}>Retry {club.short}</button></span>
        if (!stats && isResults) return <span key={club.key}>No verified {seasonLabel(team, season)} regular-season finals for the {club.short}. Choose another team or season.</span>
        return null
      })}
    </div>
  </section>
}
