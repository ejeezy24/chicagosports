import { useMemo, useState } from 'react'
import { getRoster, isHistorical, usesArchiveData } from '../api.js'
import { rosterCoach, rosterGroups, rosterSeason } from '../espn.js'
import { mlbRosterGroups, nbaRosterGroups, nflRosterGroups, nhlRosterGroups } from '../players.js'
import { sportsReference } from '../references.js'
import { seasonLabel } from '../seasons.js'
import { useAsync } from '../useAsync.js'
import { Async, Panel } from './ui.jsx'
import { ChartColumn, ChevronRight, Donut, Search, UsersRound, X } from 'lucide-react'
import { ChartSurface } from './AnalyticsCharts.jsx'
import './club-panels.css'

/** Which league publishes its own history, and what it's called on screen. */
const LEAGUE_SOURCE = {
  baseball: { label: 'MLB', groups: mlbRosterGroups },
  hockey: { label: 'the NHL', groups: nhlRosterGroups },
  football: {
    label: 'nflverse',
    groups: (data, season, team) => nflRosterGroups(data, team.abbr, season),
  },
  basketball: {
    label: 'NBA Stats / verified season archive',
    groups: nbaRosterGroups,
    coach: (data) =>
      data?.coaches?.find((coach) => !coach.IS_ASSISTANT)?.COACH_NAME ??
      data?.coaches?.find(Boolean)?.COACH_NAME ??
      null,
  },
}

export function Roster({ team, season, onOpenPlayer }) {
  return (
    <div className="club-panels">
      <Panel><RosterFeed {...{ team, season, onOpenPlayer }} /></Panel>
    </div>
  )
}

function RosterFeed({ team, season, onOpenPlayer }) {
  const state = useAsync(() => getRoster(team, season), [team.key, season])
  const source = usesArchiveData(team, season) ? LEAGUE_SOURCE[team.sport] : null
  const groups = useMemo(() => {
    if (!state.data) return []
    const raw = source ? source.groups(state.data, season, team) : rosterGroups(state.data)
    // Flat ESPN rosters such as the Bulls have no unit names.
    if (raw.length !== 1) return raw
    return buckets(raw[0].athletes, player => player.positionName || position(player))
  }, [state.data, source, team, season])

  const provider = source?.label ?? 'ESPN'
  return (
    <Async state={state} what="the roster" isEmpty={() => !groups.length}
      empty={`No ${seasonLabel(team, season)} roster is available from ${provider}.${!source && isHistorical(team, season) ? ' ESPN has limited historical roster coverage.' : ''}`}>
      {data => <RosterBody {...{ data, groups, team, season, source, onOpenPlayer }} />}
    </Async>
  )
}

const palette = ['#1960e5', '#f57739', '#0ea996', '#895fe1', '#7c99be', '#cf5788', '#48abe4']
const position = player => player.position || 'N/A'
const ageRanges = ['≤22', '23–25', '26–28', '29–31', '32–34', '35+', 'N/A']
function ageRange(player) {
  const age = Number(player.age)
  if (!(age > 0)) return 'N/A'
  return ageRanges[Math.max(0, Math.min(5, Math.ceil((age - 22) / 3)))]
}

function buckets(players, key) {
  const groups = new Map()
  for (const player of players) {
    const label = key(player)
    if (!groups.has(label)) groups.set(label, [])
    groups.get(label).push(player)
  }
  return Array.from(groups, ([label, athletes]) => ({ label, athletes }))
}

function RosterBody({ data, groups, team, season, source, onOpenPlayer }) {
  const [query, setQuery] = useState('')
  const [unit, setUnit] = useState(null)
  const [bucket, setBucket] = useState(null)
  const [byAge, setByAge] = useState(team.sport === 'basketball')
  const returned = source ? null : rosterSeason(data)
  const coach = source ? source.coach?.(data) : rosterCoach(data)
  const reference = source ? sportsReference(team, season) : null
  const mismatch = returned?.year && Number(returned.year) !== Number(season)
  const all = groups.flatMap(group => group.athletes)
  const withAge = all.filter(player => player.age > 0)
  const average = withAge.reduce((sum, player) => sum + Number(player.age), 0) / withAge.length
  const ageMode = byAge && withAge.length > 0
  const bucketKey = ageMode ? ageRange : position
  const units = groups.filter(group => !unit || group.label === unit)
  const bars = buckets(units.flatMap(group => group.athletes), bucketKey)
    .sort((a, b) => ageMode
      ? ageRanges.indexOf(a.label) - ageRanges.indexOf(b.label)
      : b.athletes.length - a.athletes.length || a.label.localeCompare(b.label))
  const high = Math.max(...bars.map(bar => bar.athletes.length))
  const needle = query.trim().toLowerCase()
  const filtered = units.map(group => ({
    ...group,
    athletes: group.athletes.filter(player => {
      if (bucket && bucketKey(player) !== bucket) return false
      if (!needle) return true
      const fields = [player.name, player.position, player.positionName, player.college,
        player.jersey != null ? '#' + player.jersey : null]
      return fields.some(field => field?.toLowerCase().includes(needle))
    }),
  })).filter(group => group.athletes.length)
  const total = filtered.reduce((n, group) => n + group.athletes.length, 0)

  return (
    <>
      {mismatch ? <p className="club-notice" role="status">
        ESPN returned its {returned.label ?? returned.year} roster. Players shown may differ from the {seasonLabel(team, season)} squad.
      </p> : null}
      <div className="club-pair roster-pair">
        <section className="club-card">
          <div className="club-heading">
            <h2><Donut /> Roster mix</h2>
            {Number.isFinite(average) && <span>Avg. age <b>{average.toFixed(1)}</b></span>}
          </div>
          <RosterMix groups={groups} total={all.length} unit={unit} select={label => {
            setUnit(prev => prev === label ? null : label)
            setBucket(null)
          }} />
        </section>
        <section className="club-card">
          <div className="club-heading">
            <h2><ChartColumn /> Player distribution</h2>
            {withAge.length > 0 && <div className="club-toggle" role="group" aria-label="Group players by">
              {['Position', 'Age'].map((label, i) => (
                <button type="button" key={label} aria-pressed={ageMode === Boolean(i)}
                  onClick={() => { setByAge(Boolean(i)); setBucket(null) }}>{label}</button>
              ))}
            </div>}
          </div>
          <ChartSurface className="roster-bars" key={unit + String(ageMode)} style={{ '--bar-count': bars.length }}
            data-many={bars.length > 8} role="group" aria-label={`Players by ${ageMode ? 'age' : 'position'}`}>
            {bars.map(({ label, athletes }, i) => (
              <button type="button" key={label} aria-pressed={bucket === label}
                aria-label={`${ageMode ? 'Age ' : ''}${label}, ${athletes.length} players`}
                title={ageMode ? label : (athletes[0].positionName || label)}
                onClick={() => setBucket(prev => prev === label ? null : label)}>
                <span style={{ '--height': athletes.length / high * 100 + '%', '--delay': i * 32 + 'ms' }}>
                  <b>{athletes.length}</b>
                </span>
                <strong>{label}</strong>
              </button>
            ))}
          </ChartSurface>
        </section>
      </div>

      <section className="club-card roster-directory">
        <div className="club-heading">
          <h2><UsersRound /> Player directory <span aria-live="polite">{total} of {all.length}</span></h2>
          <label className="roster-find">
            <Search size={17} />
            <input type="search" placeholder="Name, position, college or #" aria-label="Filter players"
              value={query} onChange={e => setQuery(e.target.value)} />
          </label>
        </div>
        <div className="club-caption">
          <span>{mismatch ? returned.label || returned.year : seasonLabel(team, season)} · {source?.label ?? 'ESPN'}</span>
          {coach && <span>{team.sport === 'baseball' ? 'Manager' : 'Head coach'} {coach}</span>}
          {reference && <a href={reference.url} target="_blank" rel="noreferrer">Cross-check on {reference.label}</a>}
        </div>
        {(unit || bucket || needle) && <div className="roster-applied">
          {unit && <button type="button" onClick={() => setUnit(null)}>{unit} <X size={14} /></button>}
          {bucket && <button type="button" onClick={() => setBucket(null)}>{ageMode ? 'Age ' : ''}{bucket} <X size={14} /></button>}
          <button type="button" onClick={() => { setQuery(''); setUnit(null); setBucket(null) }}>Clear filters</button>
        </div>}
        {!total && <p className="state">No players match {needle ? `“${query}”` : 'these filters'}.</p>}
        {filtered.map(({ label, athletes }) => (
          <div key={label} className="roster-unit">
            <h3>{label} <span>{athletes.length}</span></h3>
            <div className="roster-grid">
              {athletes.map(p => (
                <PlayerCard key={p.id ?? `${p.name}-${p.jersey}`} player={p} onOpen={onOpenPlayer} />
              ))}
            </div>
          </div>
        ))}
      </section>
    </>
  )
}

function RosterMix({ groups, total, unit, select }) {
  const selected = groups.find(group => group.label === unit)
  return (
    <ChartSurface className="roster-mix">
      <div className="roster-ring" aria-hidden="true">
        <svg viewBox="0 0 120 120">
          {groups.map(({ label, athletes }, i) => {
            const size = athletes.length / total * 100
            const start = groups.slice(0, i).reduce((n, g) => n + g.athletes.length, 0) / total * 100
            const gap = groups.length === 1 ? 0 : Math.min(.65, size / 4)
            return <circle key={label} cx="60" cy="60" r="49" fill="none" pathLength="100" strokeWidth="16"
              stroke={palette[i % palette.length]} strokeDasharray={`${size - gap} 100`}
              strokeDashoffset={-start} opacity={!selected || unit === label ? 1 : .18} />
          })}
        </svg>
        <strong>{selected?.athletes.length ?? total}</strong>
        <span>{unit ? 'in group' : 'players'}</span>
      </div>
      <div className="roster-key" role="group" aria-label="Filter by roster group">
        {groups.map(({ label, athletes }, i) => (
          <button type="button" key={label} aria-pressed={unit === label} onClick={() => select(label)}>
            <i style={{ background: palette[i % palette.length] }} />
            {label}<b>{athletes.length}</b><span>{Math.round(athletes.length / total * 100)}%</span>
          </button>
        ))}
      </div>
    </ChartSurface>
  )
}

function PlayerCard({ player: p, onOpen }) {
  const [imageStatus, setImageStatus] = useState('pending')
  const initials = p.name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()
  const line = [
    p.height, p.weight, p.age > 0 ? `${p.age} yrs` : null,
    p.bats && p.throws ? `B/T ${p.bats}/${p.throws}` : p.throws ? `${p.position === 'G' ? 'Catches' : 'Shoots'} ${p.throws}` : null,
  ].filter(Boolean).join(' · ')
  const origin = [p.college, p.birthplace].filter(Boolean).join(' · ')
  return (
    <button type="button" className="roster-person" onClick={() => onOpen?.(p.name)} aria-label={`Open ${p.name} season profile`}>
      <span className="roster-photo" aria-hidden="true">
        {imageStatus !== 'ready' && initials}
        {p.headshot && imageStatus !== 'failed' &&
          <img src={p.headshot} alt="" loading="lazy" onLoad={() => setImageStatus('ready')}
            onError={() => setImageStatus('failed')} />}
      </span>
      <span className="roster-about">
        <b>{p.name}</b>
        <span>{p.position && <strong>{p.position}</strong>}{p.jersey != null && p.jersey !== '' ? <em>#{p.jersey}</em> : null}{line}</span>
        {origin && <small>{origin}</small>}
      </span>
      <ChevronRight size={16} />
    </button>
  )
}
