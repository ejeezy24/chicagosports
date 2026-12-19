import { useState } from 'react'
import { CalendarDays, ChevronDown, RefreshCw, Trophy } from 'lucide-react'
import { getSchedule, getStandings } from '../api.js'
import { useAsync } from '../useAsync.js'
import { useLivePoll } from '../useLivePoll.js'
import { Async } from './ui.jsx'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import fragment from './raceField.frag?raw'
import { ClubLogo } from './ClubLogo.jsx'
import { SpoilerGate } from '../FanContext.jsx'
import { clinchingStatus, isCurrentRaceSeason, normalizeRaceStandings, normalizeRemaining, raceColumns } from '../playoffRace.js'
import '../playoff-race.css'

export function PlayoffRace({ team, season }) {
  const state = useAsync(async ({ fresh }) => {
    const results = await Promise.allSettled([
      getStandings(team, season, { level: 3, fresh }),
      getStandings(team, season, { level: 2, fresh }),
      getSchedule(team, season, 2, { fresh }),
    ])
    return { division: results[0], conference: results[1], schedule: results[2] }
  }, [team.key, season])
  useLivePoll(state.refresh, isCurrentRaceSeason(team, season), 60_000)

  return (
    <div className="analytics race-view" data-team={team.key}>
      <Async state={state} what="the playoff race" rows={5} isEmpty={(data) => !data} empty="No playoff race data published for this season.">
        {(data) => <RaceContent key={team.key + season} data={data} team={team} season={season} onRefresh={state.refresh} />}
      </Async>
    </div>
  )
}

function RaceContent({ data, team, season, onRefresh }) {
  const division = data.division.status === 'fulfilled' ? normalizeRaceStandings(data.division.value, season) : null
  const conference = data.conference.status === 'fulfilled' ? normalizeRaceStandings(data.conference.value, season) : null
  const schedule = data.schedule.status === 'fulfilled' && Array.isArray(data.schedule.value?.events)
    ? normalizeRemaining(data.schedule.value, team, season) : null
  const divisionGroups = division?.groups ?? []
  const conferenceGroups = conference?.groups ?? []
  const ownDivision = divisionGroups.find((group) => group.rows.some((row) => String(row.id) === String(team.espnId))) ?? null
  const ownConference = conferenceGroups.find((group) => group.rows.some((row) => String(row.id) === String(team.espnId))) ?? null
  const groups = [ownDivision, ownConference].filter(Boolean).filter((group, index, values) => values.findIndex((item) => item.name === group.name) === index)
  const extraGroups = [...divisionGroups, ...conferenceGroups].filter((group, i, list) =>
    !groups.some(selected => selected.name === group.name) && list.findIndex(item => item.name === group.name) === i)
  const mismatch = division?.seasonMismatch || conference?.seasonMismatch
  return (
    <SpoilerGate scope={`playoffrace:${team.key}:${season}`} label="playoff race">
      <div className="playoff-race">
        <section className="analytics-card chart-card">
          <div className="analytics-head race-tools">
            <h3><Trophy />{team.short} playoff race</h3>
            <button className="analytics-link" type="button" onClick={onRefresh}><RefreshCw size={15} />Refresh</button>
          </div>
          {mismatch && <p className="state error">The source returned a different season, so those standings are hidden.</p>}
          {!division && <p className="note">Division standings unavailable.</p>}
          {!conference && <p className="note">Conference standings unavailable.</p>}
          {groups.length ? <RaceChart groups={groups} team={team} /> : !mismatch && <p className="race-empty">
            {extraGroups.length ? 'No standings published for the ' + team.short + ' in this season.' : 'No standings groups were returned for this season.'}
          </p>}
          <p className="race-note">Seeds are ESPN’s published positions where available. Qualification cutoffs and wild-card tiebreakers are not inferred.</p>
        </section>
        {groups.map((group, index) => <RaceTable key={`${group.name}-${index}`} group={group} team={team} />)}
        {extraGroups.length ? <details className="race-more"><summary>Other standings groups ({extraGroups.length})</summary>{extraGroups.map((group, index) => <RaceTable key={`${group.name}-extra-${index}`} group={group} team={team} />)}</details> : null}
        {!schedule ? <p className="note">Remaining schedule unavailable.</p> : null}
        {schedule && !schedule.seasonMismatch ? <Remaining games={schedule.games} /> : null}
        {schedule?.seasonMismatch ? <p className="note">Remaining games hidden because the schedule season did not match.</p> : null}
        <div className="race-footer">
          <a href={`https://www.espn.com/${team.league}/standings?season=${season}`} target="_blank" rel="noreferrer">Source: ESPN standings</a>
          {isCurrentRaceSeason(team, season) ? <span>Updates while this tab is visible.</span> : <span>Historical season snapshot.</span>}
        </div>
      </div>
    </SpoilerGate>
  )
}

const statFor = (entry, key) => entry.stats.find(stat => stat.key === key)
const rowKey = entry => String(entry.id ?? entry.team)
const metrics = { points: 'Points', winPercent: 'Win percentage', wins: 'Wins', losses: 'Losses' }

function RaceChart({ groups, team }) {
  const [name, setName] = useState('')
  const [metric, setMetric] = useState('')
  const [selected, setSelected] = useState(null)
  const [hover, setHover] = useState(null)
  const group = groups.find(entry => entry.name === name) ?? groups[0]
  const available = Object.keys(metrics).filter(key =>
    (key !== 'points' || team.sport === 'hockey') &&
    group.rows.every(row => {
      const value = statFor(row, key)?.value
      return Number.isFinite(value) && value >= 0 && (key !== 'winPercent' || value <= 1)
    }))
  const active = available.includes(metric) ? metric : available[0]
  const home = group.rows.find(row => rowKey(row) === String(team.espnId))
  const current = group.rows.find(row => rowKey(row) === selected) ?? home
  const score = entry => statFor(entry, active).value
  const sorted = active ? [...group.rows].sort((a, b) => (score(b) - score(a)) * (active === 'losses' ? -1 : 1)) : []
  const max = active === 'winPercent' ? 1 : Math.max(1, ...sorted.map(score))
  const values = Float32Array.from(sorted.slice(0, 32), row => score(row) / max)
  const focus = sorted.indexOf(sorted.find(row => rowKey(row) === hover) ?? current)
  const empty = !active || !available.some(key => group.rows.some(row => statFor(row, key).value > 0))
  return <>
    <div className="race-controls">
      {groups.length > 1 ? <label className="chart-select">{group.name}<ChevronDown size={15} />
        <select aria-label="Race group" value={group.name} onChange={event => { setName(event.target.value); setSelected(null) }}>
          {groups.map(entry => <option key={entry.name}>{entry.name}</option>)}
        </select>
      </label> : <strong>{group.name}</strong>}
      {!empty && <label className="chart-select">{metrics[active]}<ChevronDown size={15} />
        <select aria-label="Race statistic" value={active} onChange={event => setMetric(event.target.value)}>
          {available.map(key => <option key={key} value={key}>{metrics[key]}</option>)}
        </select>
      </label>}
    </div>
    {empty ? <p className="race-empty">No comparable results published for this group yet.</p> :
      <div className="race-dashboard">
        <ChartSurface key={group.name + active} className="race-bars" role="group" aria-label={group.name + ' by ' + metrics[active]}>
          <div className="race-lanes">
            {sorted.length <= 32 && <div className="race-field"><div>
              <ShaderCanvas fragment={fragment} uniforms={{
                uValues: values, uCount: values.length, uHome: sorted.indexOf(home),
                uFocus: [values[focus], 1 - (focus + .5) / values.length],
              }} />
            </div></div>}
            {sorted.map(row => <button type="button" key={rowKey(row)} data-home={row === home}
              aria-pressed={current === row}
              onMouseEnter={() => setHover(rowKey(row))} onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(rowKey(row))} onBlur={() => setHover(null)}
              onClick={() => setSelected(rowKey(row))}>
              <span>{row.team}</span>
              <i><i style={{ width: score(row) / max * 100 + '%' }} /></i>
              <b>{statFor(row, active).displayValue}</b>
            </button>)}
          </div>
        </ChartSurface>
        <RaceProfile entry={current} team={team} home={current === home} />
      </div>}
  </>
}

function RaceProfile({ entry, team, home }) {
  const seed = numberOrSeed(entry)
  const record = ['wins', 'losses', team.sport === 'hockey' ? 'otLosses' : 'ties']
    .map(key => statFor(entry, key)?.value)
  if (record[2] == null || (!record[2] && team.sport !== 'hockey')) record.pop()
  const available = record.every(Number.isFinite)
  const logo = home ? '/clubs/' + team.key + '.png' : entry.logo
  const initials = entry.abbr || entry.team.split(' ').map(word => word[0]).join('').slice(0, 3)
  return <section className="race-profile" aria-live="polite">
    <div><ClubLogo src={logo} abbreviation={initials} /><h4>{entry.team}</h4></div>
    <div className="race-record">
      <div><span>Record</span><b>{available ? record.join('–') : '—'}</b></div>
      <div><span>Seed</span><b>{seed ? '#' + seed : '—'}</b></div>
    </div>
    <p>{clinchingStatus(entry)}</p>
  </section>
}

function RaceTable({ group, team }) {
  const row = group.rows.find((candidate) => String(candidate.id) === String(team.espnId))
  const columns = raceColumns(team, row ?? group.rows[0] ?? { stats: [] })
  const seedAvailable = group.rows.length > 0 && group.rows.every((entry) => numberOrSeed(entry) !== null)
  const orderedRows = seedAvailable ? [...group.rows].sort((a, b) => numberOrSeed(a) - numberOrSeed(b)) : group.rows
  return (
    <section className="race-group analytics-card chart-card">
      <h3>{group.name}</h3>
      <p className="race-ancestry">{group.ancestry.join(' / ')}{columns.some(column => column.key === 'gamesBehind') ? ' · GB is behind this group’s leader.' : ''}{seedAvailable ? ' · Ordered by published seed.' : ' · Source order; no playoff cutoff implied.'}</p>
      <div className="table-wrap"><table><thead><tr><th>Team</th>{columns.map((column) => <th key={column.key}>{column.label}</th>)}<th>Clinching status</th></tr></thead>
        <tbody>{orderedRows.map((entry) => <tr key={entry.id ?? entry.team} className={String(entry.id) === String(team.espnId) ? 'me' : undefined}><th>{entry.team}</th>{columns.map((column) => <td key={column.key}>{entry.stats.find((stat) => stat.key === column.key)?.displayValue ?? '—'}</td>)}<td>{clinchingStatus(entry)}</td></tr>)}</tbody>
      </table></div>
    </section>
  )
}

function numberOrSeed(row) {
  const stat = row.stats.find((item) => item.key === 'playoffSeed' || item.abbreviation === 'SEED')
  const value = Number(stat?.value ?? stat?.displayValue)
  return Number.isFinite(value) && value > 0 ? value : null
}

function Remaining({ games }) {
  const [showAll, setShowAll] = useState(false)
  return <section className="race-remaining analytics-card chart-card">
    <div className="analytics-head">
      <h3><CalendarDays />Scheduled games remaining <span>{games.length}</span></h3>
      {games.length > 8 && <button type="button" className="analytics-link" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
        {showAll ? 'Show fewer' : 'Show all games'}
      </button>}
    </div>
    {games.length ? <ul>{(showAll ? games : games.slice(0, 8)).map(game =>
      <li key={game.id ?? game.date}>
        <time dateTime={game.date}>
          {new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', ...(game.timeTbd ? {} : { hour: 'numeric', minute: '2-digit' }) }).format(new Date(game.date))}
          {game.timeTbd ? ' · Time TBD' : ' CT'}
        </time>
        <span>{game.home ? 'vs' : '@'} {game.opponent}</span>
      </li>)}</ul> : <p className="note">No unfinished regular-season games in the source schedule.</p>}
  </section>
}
