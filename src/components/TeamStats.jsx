import { useMemo, useState } from 'react'
import { ChartBar, ChartSpline, ChevronDown, SlidersHorizontal, Split } from 'lucide-react'
import { getStandings, getTeamStats } from '../api.js'
import { curatedStatCategories, footballStatsFromGames, statCategories } from '../espn.js'
import { analyzeSeason } from '../analytics.js'
import { bearsEfficiency } from '../bearsData.js'
import { isPartialSchedule } from '../coverage.js'
import { formatDate } from '../format.js'
import { snapshotFor } from '../resultsSnapshot.js'
import { seasonLabel } from '../seasons.js'
import { teamRanks } from '../teamRanks.js'
import { derivedCategories, marginRecords, trendFormat, trendMetrics, trendValues } from '../teamTrends.js'
import { useAsync } from '../useAsync.js'
import { useSchedule } from '../useSchedule.js'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { ComparisonPlot } from './ComparisonPlot.jsx'
import { TeamComparison } from './TeamComparison.jsx'
import { Async, Panel } from './ui.jsx'
import '../team-stats.css'

function displayRate(key, value) {
  if (key === 'division') return (value * 100).toFixed(1) + '%'
  return (key === 'margin' && value > 0 ? '+' : '') + value.toFixed(2)
}

function RankingChart({ team, season }) {
  const [local, setLocal] = useState(false)
  // A missing standings feed must not prevent access to the statistics feed.
  const { data } = useAsync(async () => {
    const standings = await getStandings(team, season, { level: 2 })
    return {
      league: teamRanks(standings, team, season),
      local: teamRanks(standings, team, season, true),
    }
  }, [team.key, season])
  const chart = local ? data?.local : data?.league
  if (!chart) return null
  const { metrics, count, conference } = chart

  return (
    <section className="team-ranks" aria-label="Team ranking comparison">
      <div className="team-ranks-head">
        <h2><ChartBar size={22} aria-hidden="true" />How the {team.short} rank</h2>
        <div role="group" aria-label="Compare against">
          <button aria-pressed={!local} onClick={() => setLocal(false)}>{team.leagueLabel}</button>
          <button aria-pressed={local} onClick={() => setLocal(true)}>{conference}</button>
        </div>
      </div>
      <div className="rank-cards" aria-live="polite">
        {metrics.map(({ key, label, rank, tied, value, median }, index) => (
          <div key={key} style={{ '--rank-delay': `${index * 85}ms` }}>
            <h3>{label}</h3>
            <div className="rank-score">
              <strong>{displayRate(key, value)}</strong>
              <span><b>{tied ? 'T-' : '#'}{rank}</b> of {count}</span>
            </div>
            <div className="rank-track" aria-hidden="true">
              <div style={{ width: (100 * (count - rank + 1) / count) + '%' }} />
            </div>
            <span>{local ? conference : team.leagueLabel} median <b>{displayRate(key, median)}</b></span>
          </div>
        ))}
      </div>
      <p>{seasonLabel(team, season)} regular season · Ranked from ESPN standings before rounding. Longer bars show higher ranks. T marks a tie.</p>
    </section>
  )
}

function TeamTrend({ team, games, efficiency }) {
  const [metric, setMetric] = useState(efficiency ? 'yardsPerPlay' : 'score')
  const [window, setWindow] = useState(1)
  const [cursor, setCursor] = useState(null)
  const key = efficiency ? metric : 'score'
  const data = key === 'score' ? games : efficiency.games
  const rows = useMemo(() => trendValues(data, key, window), [data, key, window])
  const at = Math.min(cursor ?? rows.length - 1, rows.length - 1)
  const game = data[at].game ?? data[at]
  const windows = { 1: 'Each game', 5: 'Rolling 5', 0: 'Season average' }
  return <section className="analytics-card chart-card">
    <div className="analytics-head">
      <h3><ChartSpline />{efficiency ? 'Game trends' : 'Scoring trends'}</h3>
      <div className="compare-tools">
        {efficiency && <label className="chart-select">{trendMetrics[key]}<ChevronDown size={15} />
          <select aria-label="Trend statistic" value={key} onChange={e => { setMetric(e.target.value); setCursor(null) }}>
            {Object.entries(trendMetrics).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>}
        <label className="chart-select">{windows[window]}<ChevronDown size={15} />
          <select aria-label="Trend window" value={window} onChange={e => setWindow(Number(e.target.value))}>
            {[1, 5, 0].map(value => <option key={value} value={value}>{windows[value]}</option>)}
          </select>
        </label>
      </div>
    </div>
    <ComparisonPlot key={key + window} rows={rows} labels={[team.short, 'Opponents']} at={at}
      onChange={setCursor} format={value => trendFormat(key, value)}>
      <strong>{game.week ? 'Wk ' + game.week : formatDate(game.date)}</strong> {game.home || game.neutral ? 'vs' : '@'} {game.opponent.name} · {game.result} {game.ourScore}–{game.theirScore}
    </ComparisonPlot>
    <p className="compare-caption">{key === 'score' ? games.length + ' regular-season finals' : data.length + ' of ' + games.length + ' ESPN box scores'} · {window === 1 ? 'Individual games' : window === 5 ? 'Up to five games ending at each point' : 'Average through each game'}.</p>
  </section>
}

function Breakdown({ team, games, efficiency }) {
  const [record, setRecord] = useState(false)
  const samples = marginRecords(team, games)
  const unit = team.league === 'mlb' ? 'run' : team.league === 'nhl' ? 'goal' : 'point'
  const plays = efficiency && !record
  const labels = plays ? ['Bears', 'Opponents'] : ['Wins', 'Losses', 'Ties']
  const rows = plays ? [
    ['First downs', 'firstDowns'], ['Net pass yards', 'passingYards'], ['Rush yards', 'rushingYards'],
    ['Sacks made', 'sacks'], ['Takeaways', 'takeaways'],
  ].map(([label, key]) => [label, efficiency.bears[key], efficiency.opponents[key]])
    : samples.map(s => [s.label, s.wins, s.losses, s.ties])
  return <section className="analytics-card chart-card stat-breakdown">
    <div className="analytics-head">
      <h3><Split />{plays ? 'Production' : 'Record splits'}</h3>
      {efficiency && <button className="analytics-link" onClick={() => setRecord(!record)}>{plays ? 'Record splits' : 'Production'}</button>}
    </div>
    <div className="plot-key">{labels.map(label => <span key={label}><i className="key-square" />{label}</span>)}</div>
    <ChartSurface key={String(plays)} className="breakdown-rows">
      {rows.map(([label, ...values], index) => {
        const total = values.reduce((a, b) => a + b, 0)
        return <div key={label} style={{ '--delay': index * 55 + 'ms' }}>
          <div><span>{label}</span><b>{!plays && !total ? '—' : values.slice(0, values[2] ? 3 : 2).map(n => n.toLocaleString()).join('  /  ')}</b></div>
          <div className="breakdown-track">{values.map((n, i) => <i key={i} style={{ width: total ? 100 * n / total + '%' : 0 }} />)}</div>
        </div>
      })}
    </ChartSurface>
    <p className="compare-caption">{plays ? 'Share of combined totals across ' + efficiency.played + ' ESPN box scores.' : 'Margins use the final ' + unit + ' difference. Home and away exclude neutral sites.'}</p>
  </section>
}

export function TeamStats({ team, season }) {
  const [advanced, setAdvanced] = useState(false)
  const football = team.sport === 'football'
  const schedule = useSchedule(team, season)
  const provider = useAsync(() => football ? Promise.resolve(null) : getTeamStats(team, season), [team.key, season])
  const saved = schedule.state.loading || schedule.state.error
  const stats = useMemo(() => isPartialSchedule(team, season) ? null :
    analyzeSeason(team, saved ? snapshotFor(team, season) : schedule.games, season), [team, season, schedule.games, saved])
  const efficiency = useMemo(() => football && stats ? bearsEfficiency(stats.games) : null, [football, stats])
  const feed = football ? schedule.state : provider
  const state = football ? {
    ...feed,
    data: stats ? footballStatsFromGames([...stats.games, ...schedule.games.filter(game => !game.completed)]) : null,
    error: stats ? null : feed.error,
    loading: !stats && feed.loading,
  } : provider

  return (
    <div className="team-statistics analytics compare-view" data-team={team.key}>
      {isPartialSchedule(team, season) ?
        <p className="compare-caption">Team comparison needs a complete regular-season schedule. This archive covers only part of the season.</p> :
        <TeamComparison team={team} season={season} schedule={schedule.state} />}
      {stats && <div className="analytics-grid stat-explorer">
        <TeamTrend team={team} games={stats.games} efficiency={efficiency} />
        <Breakdown team={team} games={stats.games} efficiency={efficiency} />
      </div>}
      {saved && stats && <p className="compare-caption">Saved results for {seasonLabel(team, season)}. {schedule.state.error && <button className="analytics-link" onClick={schedule.state.retry}>Retry schedule</button>}</p>}
      <RankingChart team={team} season={season} />
      <Panel
        title={`${seasonLabel(team, season)} team statistics`}
        aside={team.sport === 'football' ? 'Regular-season record · scoring' : 'Totals · per game · ESPN rank'}
      >
        <Async
          state={state}
          what="team statistics"
          rows={4}
          isEmpty={(d) => statCategories(d).length === 0}
          empty={`No team statistics published for ${seasonLabel(team, season)}.`}
        >
          {(data) => {
            const groups = advanced
              ? [...(stats ? derivedCategories(team, stats.games, efficiency) : []), ...statCategories(data)]
              : curatedStatCategories(data, team.sport)
            // The saved results cover finals only. They cannot establish the
            // scheduled game count for an unfinished season.
            const categories = saved && football
              ? groups.map(group => ({ ...group, stats: group.stats.filter(stat => stat.key !== 'gamesScheduled') }))
              : groups
            return <>
              <div className="stats-toolbar">
                <p>{advanced ? 'All available statistics.' : 'Key statistics.'} {football ? 'Totals use regular-season finals.' : 'ESPN’s comparison group can vary by stat.'}</p>
                <button aria-pressed={advanced} onClick={() => setAdvanced((value) => !value)}>
                  <SlidersHorizontal size={16} aria-hidden="true" />{advanced ? 'Key stats' : 'Advanced stats'}
                </button>
              </div>
              {advanced && stats && <p className="stat-method">Expected wins use the Pythagorean formula with a scoring exponent of {stats.exponent}. Ties count as half a win against expectation. {efficiency && 'Dropbacks include pass attempts and sacks. A dash means no attempts.'}</p>}
              <div className="stat-groups">
                {categories.map((cat) => (
                  <div className="stat-group" key={cat.name}>
                    <h3>{cat.name}</h3>
                    {cat.stats.map((s) => (
                      <div className="stat-row" key={s.key}>
                        <div className="lbl" title={s.label}>
                          {s.label}
                        </div>
                        <div className="val">
                          {s.value}
                          {s.perGame ? (
                            <span className="rank">{s.perGame}/g</span>
                          ) : null}
                          {s.rank ? <span className="rank">{s.rank}</span> : null}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          }}
        </Async>
      </Panel>
    </div>
  )
}
