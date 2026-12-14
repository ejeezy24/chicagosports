import { useState } from 'react'
import { ArrowLeftRight, Award, ChartSpline, ChevronDown, History } from 'lucide-react'
import { getSchedule, getPlayerStats, usesArchiveData } from '../api.js'
import { scheduleEvents } from '../espn.js'
import { espnPlayerStats, mlbPlayerStats, archivedPlayerStats } from '../players.js'
import { useAsync } from '../useAsync.js'
import { seasonOptions, seasonLabel } from '../seasons.js'
import { scheduleFloor } from '../coverage.js'
import { seasonSummary } from '../fan.js'
import { analyzeSeason } from '../analytics.js'
import { showdownSeries, signedValue } from '../teamTrends.js'
import { SpoilerGate } from '../FanContext.jsx'
import { Async } from './ui.jsx'
import { ComparisonPlot } from './ComparisonPlot.jsx'
import './matchups.css'

const choices = { wins: 'Wins', margin: 'Differential', scored: 'Scored', allowed: 'Allowed' }

export function Showdown({ team, season }) {
  const options = seasonOptions(team, { includeOlder: true }).filter(s => s >= scheduleFloor(team))
  const [left, setLeft] = useState(options.includes(season) ? season : options[0])
  const [right, setRight] = useState(options.find(s => s < left) ?? options.find(s => s !== left))
  function picker(side, year) {
    return <label className="chart-select"><i />{seasonLabel(team, year)}<ChevronDown size={16} />
      <select aria-label={'Season ' + side} value={year} onChange={e => {
        const next = Number(e.target.value)
        if (next === (side === 'A' ? right : left)) swap()
        else if (side === 'A') setLeft(next)
        else setRight(next)
      }}>
        {options.map(s => <option key={s} value={s}>{seasonLabel(team, s)}</option>)}
      </select>
    </label>
  }
  function swap() { setLeft(right); setRight(left) }
  return <div className="analytics compare-view season-duel" data-team={team.key}>
    <div className="analytics-card chart-card analytics-head matchup-heading">
      <h3><History />Season showdown</h3>
      <div className="compare-tools">
        {picker('A', left)}
        <button className="swap-years" aria-label="Swap seasons" onClick={swap}><ArrowLeftRight size={17} /></button>
        {picker('B', right)}
      </div>
    </div>
    <SpoilerGate scope={`showdown:${team.key}:${left}:${right}`} label="comparison">
      <Comparison key={`${left}:${right}`} team={team} left={left} right={right} />
    </SpoilerGate>
  </div>
}

function Comparison({ team, left, right }) {
  const state = useAsync(() => Promise.all([left, right].map(async year => {
    const data = await getSchedule(team, year)
    return analyzeSeason(team, scheduleEvents(data, team.espnId), year)?.games ?? []
  })), [team.key, left, right])
  return <Async state={state} what="season comparison" isEmpty={d => !d[0].length || !d[1].length}
    empty="Both seasons need completed games with scores before they can be compared. Choose an earlier season.">
    {games => <ComparisonResults team={team} left={left} right={right} games={games} />}
  </Async>
}

function ComparisonResults({ team, left, right, games }) {
  const max = Math.min(games[0].length, games[1].length)
  const [count, setCount] = useState(max)
  const [key, setKey] = useState('wins')
  const labels = [left, right].map(year => seasonLabel(team, year))
  const selected = games.map(list => list.slice(0, count))
  const summaries = selected.map(seasonSummary)
  const rows = [
    ['Record', s => s.record], ['Scored', s => s.scored], ['Allowed', s => s.allowed],
    ['Scored / game', s => s.average], ['Allowed / game', s => (s.allowed / count).toFixed(1)],
    ['Differential', s => signedValue(s.differential)],
    ['Home record', (_, i) => seasonSummary(selected[i].filter(g => g.home && !g.neutral)).record],
    ['Away record', (_, i) => seasonSummary(selected[i].filter(g => !g.home && !g.neutral)).record],
  ]
  return <>
    <div className="analytics-grid">
      <section className="analytics-card chart-card">
        <div className="analytics-head">
          <h3><ChartSpline />Season pace</h3>
          <label className="chart-select">{choices[key]}<ChevronDown size={15} />
            <select aria-label="Showdown statistic" value={key} onChange={e => setKey(e.target.value)}>
              {Object.entries(choices).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
        </div>
        <ComparisonPlot key={key} sliderClass="comparison-slider" rows={showdownSeries(games, key)}
          at={count - 1} labels={labels} onChange={index => setCount(index + 1)} format={key === 'margin' ? signedValue : String}>
          Through game <strong>{count}</strong> of {max}
        </ComparisonPlot>
        <p className="compare-caption">Cumulative regular-season totals through the same number of completed games.</p>
      </section>
      <section className="analytics-card chart-card duel-breakdown">
        <table className="comparison-table">
          <thead><tr><th scope="col">{team.short}</th>{labels.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{rows.map(([label, read]) => <tr key={label}>
            <th scope="row">{label}</th>
            {summaries.map((s, i) => <td key={i}>{read(s, i)}</td>)}
          </tr>)}</tbody>
        </table>
        <p className="compare-caption">{team.league === 'nhl' && 'Losses include overtime and shootouts. '}Home and away splits exclude neutral sites.</p>
      </section>
    </div>
    <div className="duel-leaders">{[left, right].map(year => <SeasonLeaders key={year} team={team} season={year} />)}</div>
  </>
}

function SeasonLeaders({ team, season }) {
  const historical = team.sport === 'football' || usesArchiveData(team, season)
  const supported = team.sport !== 'football' || Number(season) >= 1999
  const state = useAsync(() => supported ? getPlayerStats(team, season) : Promise.resolve(null), [team.key, season, supported])
  const groups = team.sport === 'baseball' ? mlbPlayerStats(state.data, team.mlbId) : historical ? archivedPlayerStats(team, state.data) : espnPlayerStats(state.data)
  const leaders = groups.flatMap((group) => {
    const choices = /pitch/i.test(group.name) ? ['SO', 'W', 'SV'] : ['HR', 'RBI', 'PTS', 'P', 'YDS', 'TD', 'G']
    const label = choices.find((c) => group.columns.includes(c))
    const index = group.columns.indexOf(label)
    if (index < 0) return []
    const rows = group.rows.filter((p) => p.values[index] !== '' && p.values[index] !== '—' && Number.isFinite(Number(String(p.values[index]).replaceAll(',', ''))))
    const best = Math.max(...rows.map((p) => Number(String(p.values[index]).replaceAll(',', ''))))
    const winners = rows.filter((p) => Number(String(p.values[index]).replaceAll(',', '')) === best)
    return winners.length ? [{ category: group.name, label, value: best, name: winners.map((p) => p.name).join(', ') }] : []
  }).slice(0, 3)
  return <section className="analytics-card chart-card leader-card">
    <div className="analytics-head"><h3><Award />{seasonLabel(team, season)} leaders</h3></div>
    <p className="compare-caption">Full season · Independent of the game slider</p>
    {!supported ? <p>Historical team leaders unavailable for this league.</p> :
      <Async state={state} what="season leaders" isEmpty={() => !leaders.length} empty="No season leaders published.">
        {() => leaders.map(leader => <div className="leader" key={leader.category}>
          <span>{leader.category} · {leader.label}</span><strong>{leader.name}</strong><b>{leader.value}</b>
        </div>)}
      </Async>}
  </section>
}
