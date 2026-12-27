import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChartBar, ChevronDown, Scale, Trophy } from 'lucide-react'
import { getStandings, usesArchiveData } from '../api.js'
import { seasonLabel } from '../seasons.js'
import { prepareStandings, sortStandings } from '../standingsMetrics.js'
import { useAsync } from '../useAsync.js'
import { useLivePoll } from '../useLivePoll.js'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { ClubLogo } from './ClubLogo.jsx'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import standingsRadar from './standingsRadar.frag?raw'
import { Async, Panel } from './ui.jsx'
import './club-panels.css'

const percent = rate => (rate * 100).toFixed(1) + '%'
const decimal = rate => rate.toFixed(1)

export function Standings({ team, season }) {
  return (
    <div className="club-panels">
      <Panel><StandingsFeed team={team} season={season} /></Panel>
    </div>
  )
}

function StandingsFeed({ team, season }) {
  const state = useAsync(({ fresh }) => getStandings(team, season, { fresh }), [team.key, season])
  useLivePoll(state.refresh, !usesArchiveData(team, season), 5 * 60_000)
  const groups = useMemo(() => prepareStandings(state.data, team, season), [state.data, team, season])
  return (
    <Async state={state} what="standings" rows={4} isEmpty={() => !groups.length}
      empty={`No standings published for ${seasonLabel(team, season)}.`}>
      {() => <StandingsBody groups={groups} team={team} season={season} />}
    </Async>
  )
}

function StandingsBody({ groups, team, season }) {
  const hockey = team.league === 'nhl'
  const [rivalKey, setRival] = useState(null)
  const [division, setDivision] = useState('')
  const [sort, setSort] = useState({ key: hockey ? 'points' : 'winPct', direction: 'descending' })
  const selected = groups[0]
  const rows = groups.flatMap(group => group.rows)
  const own = selected.rows.find(row => row.own)
  const rival = rows.find(row => row.key === rivalKey) ?? rows.find(row => !row.own)
  const compare = own && rival
  const visible = groups.filter(group => !division || group.name === division)
  const columns = [
    ['wins', 'W', 'Wins'], ['losses', 'L', 'Losses'],
    ...(team.league === 'nfl' || (hockey && season < 2006) || rows.some(row => row.values.ties) ? [['ties', 'T', 'Ties']] : []),
    ...(hockey && season >= 2000 ? [['ot', 'OTL', 'Overtime losses']] : []),
    hockey ? ['points', 'PTS', 'Standings points'] : ['winPct', 'PCT', 'Win percentage'],
    ['behind', hockey ? 'Pts back' : 'GB', hockey ? 'Points behind' : 'Games behind'],
    ['scored', { mlb: 'RS', nhl: 'GF' }[team.league] ?? 'PF', 'Scored'],
    ['allowed', { mlb: 'RA', nhl: 'GA' }[team.league] ?? 'PA', 'Allowed'],
    ['margin', 'Diff', 'Scoring differential'],
    ['home', 'Home', 'Home win rate'], ['away', 'Away', 'Away win rate'], ['streak', 'Strk', 'Streak'],
  ].filter(([key]) => rows.some(row => row.values[key] != null))

  function sortBy(key) {
    setSort(prev => ({
      key,
      direction: (prev.key === key ? prev.direction === 'descending' : ['losses', 'allowed', 'behind'].includes(key))
        ? 'ascending' : 'descending',
    }))
  }

  return (
    <>
      {compare && (
        <div className="club-pair">
          <DivisionRace group={selected} rival={rival} hockey={hockey} setRival={setRival} />
          <Comparison {...{ groups, own, rival, setRival, team }} />
        </div>
      )}
      {!own && <p className="club-notice">ESPN did not list the {team.short} in these standings.</p>}
      <section className="club-card standings-ledger">
        <div className="club-heading">
          <h2><Trophy /> {seasonLabel(team, season)} {team.leagueLabel} standings</h2>
          {groups.length > 1 && (
            <label className="standings-picker">
              <select aria-label="Show standings for" value={division} onChange={e => setDivision(e.target.value)}>
                <option value="">All groups</option>
                {groups.map(group => <option key={group.name}>{group.name}</option>)}
              </select>
              <ChevronDown size={15} />
            </label>
          )}
        </div>
        <div className="club-caption">ESPN · Regular season · Select a column heading to sort</div>
        {visible.map(group => (
          <StandingsTable key={group.name} {...{ group, columns, sort, sortBy }} />
        ))}
      </section>
    </>
  )
}

function DivisionRace({ group, rival, hockey, setRival }) {
  // A few historical seasons have only league-wide tables. Keep the leader,
  // Chicago and the selected rival in view without pushing the table offscreen.
  const rows = group.rows
  const pinned = row => row.own || row === rival
  const rest = rows.filter(row => !pinned(row)).slice(0, 8 - rows.filter(pinned).length)
  const shown = rows.filter(row => pinned(row) || rest.includes(row))
  const high = hockey ? Math.max(1, ...rows.map(row => row.race)) : 1
  return (
    <section className="club-card">
      <div className="club-heading">
        <h2><ChartBar /> {group.name}</h2>
        <span>{hockey ? 'Points' : 'Win percentage'}</span>
      </div>
      <div className="club-caption">{shown.length < rows.length ? `Showing ${shown.length} of ${rows.length} clubs · ` : ''}Select a rival to compare</div>
      <ChartSurface className="standings-race">
        {shown.map((row, i) => {
          const Tag = row.own ? 'div' : 'button'
          return (
            <Tag key={row.key} className="standings-club" data-own={row.own}
              {...(row.own ? {} : { type: 'button', 'aria-pressed': row === rival, 'aria-label': `Compare with ${row.team}`, onClick: () => setRival(row.key) })}>
              <ClubLogo src={row.logo} abbreviation={row.abbr} />
              <span className="standings-name">{row.team}</span>
              <span className="standings-record">{row.record}</span>
              <span className="standings-track">
                {row.race != null && <i style={{ width: row.race / high * 100 + '%', '--delay': i * 65 + 'ms' }} />}
              </span>
              <b>{row.race == null ? '—' : hockey ? row.race : percent(row.race)}</b>
            </Tag>
          )
        })}
      </ChartSurface>
    </section>
  )
}

function radarPoint(index, count, value, radius) {
  const angle = (index / count) * Math.PI * 2
  return [100 + Math.sin(angle) * radius * value, 100 - Math.cos(angle) * radius * value]
}

function StandingsRadar({ axes, own, rival, rivalIndex, focusAxis, setFocusAxis }) {
  const count = axes.length
  const vectors = useMemo(() => {
    const ownArr = new Float32Array(6)
    const rivalArr = new Float32Array(6)
    axes.forEach((axis, i) => {
      ownArr[i] = axis.ownNorm
      rivalArr[i] = axis.rivalNorm
    })
    return { ownArr, rivalArr }
  }, [axes])

  const uniforms = useMemo(() => ({
    uOwn: vectors.ownArr,
    uRival: vectors.rivalArr,
    uCount: count,
    uFocus: [rivalIndex, focusAxis ?? -1],
  }), [vectors, count, rivalIndex, focusAxis])

  const radius = 74
  const ownPoly = axes.map((axis, i) => radarPoint(i, count, axis.ownNorm, radius).join(',')).join(' ')
  const rivalPoly = axes.map((axis, i) => radarPoint(i, count, axis.rivalNorm, radius).join(',')).join(' ')
  const active = focusAxis !== null ? axes[focusAxis] : null

  return (
    <div className="standings-radar" onPointerLeave={() => setFocusAxis(null)}>
      <ShaderCanvas className="standings-radar-gl" fragment={standingsRadar} uniforms={uniforms} />
      <div className="standings-radar-stage">
        <svg className="standings-radar-svg" viewBox="0 0 200 200" fill="none" aria-hidden="true">
          {[0.25, 0.5, 0.75, 1].map(ring => (
            <circle key={ring} cx="100" cy="100" r={radius * ring} className="radar-ring" />
          ))}
          {axes.map((axis, i) => {
            const [x, y] = radarPoint(i, count, 1, radius)
            return <line key={axis.label} x1="100" y1="100" x2={x} y2={y} className="radar-spoke"
              data-active={focusAxis === i} />
          })}
          <polygon points={rivalPoly} className="radar-poly rival" />
          <polygon points={ownPoly} className="radar-poly own" />
        </svg>
        {axes.map((axis, i) => {
          const angle = (i / count) * Math.PI * 2
          const left = 50 + Math.sin(angle) * 43.5
          const top = 50 - Math.cos(angle) * 43.5
          return (
            <button
              key={axis.label}
              type="button"
              className="standings-radar-label"
              data-active={focusAxis === i}
              style={{ left: left + '%', top: top + '%' }}
              aria-label={`${axis.label}: ${own.abbr || own.team} ${axis.format(axis.left)}, ${rival.abbr || rival.team} ${axis.format(axis.right)}`}
              onPointerEnter={() => setFocusAxis(i)}
              onFocus={() => setFocusAxis(i)}
              onBlur={() => setFocusAxis(prev => prev === i ? null : prev)}
              onClick={() => setFocusAxis(prev => prev === i ? null : i)}
            >
              {axis.short}
            </button>
          )
        })}
      </div>
      {active && (
        <div className="standings-radar-readout" aria-hidden="true">
          <span>{active.short}</span>
          <b className="own">{active.format(active.left)}</b>
          <i>vs</i>
          <b className="rival">{active.format(active.right)}</b>
        </div>
      )}
    </div>
  )
}

function Comparison({ groups, own, rival, setRival, team }) {
  const [focusAxis, setFocusAxis] = useState(null)
  const unit = { mlb: 'Runs', nhl: 'Goals' }[team.league] ?? 'Points'
  const allRows = useMemo(() => groups.flatMap(group => group.rows), [groups])
  const metrics = useMemo(() => {
    const maxOf = (pick, floor) => Math.max(floor, ...allRows.map(pick).filter(Number.isFinite))
    const maxRace = team.league === 'nhl' ? maxOf(row => row.race, 1) : 1
    const maxFor = maxOf(row => row.forRate, 1)
    const maxAgainst = maxOf(row => row.againstRate, 1)
    const normalize = (value, ceiling) => Math.max(0.08, Math.min(1, value / Math.max(0.0001, ceiling)))
    return [
      [team.league === 'nhl' ? 'Standings points' : 'Win percentage', own.race, rival.race, team.league === 'nhl' ? String : percent, team.league === 'nhl' ? 'PTS' : 'WIN%', maxRace],
      [unit + ' scored / game', own.forRate, rival.forRate, decimal, { mlb: 'RS/G', nhl: 'GF/G' }[team.league] ?? 'PF/G', maxFor],
      [unit + ' allowed / game', own.againstRate, rival.againstRate, decimal, { mlb: 'RA/G', nhl: 'GA/G' }[team.league] ?? 'PA/G', maxAgainst],
      ['Home win rate', own.values.home, rival.values.home, percent, 'HOME', 1],
      ['Away win rate', own.values.away, rival.values.away, percent, 'AWAY', 1],
    ].filter(([, left, right]) => Number.isFinite(left) && Number.isFinite(right))
      .map(([label, left, right, format, short, ceiling]) => ({
        label, left, right, format, short,
        ownNorm: normalize(left, ceiling),
        rivalNorm: normalize(right, ceiling),
      }))
  }, [allRows, own, rival, team.league, unit])
  const rivalIndex = Math.max(0, allRows.findIndex(row => row.key === rival.key))
  const activeAxis = focusAxis !== null && focusAxis < metrics.length ? focusAxis : null

  return (
    <section className="club-card">
      <div className="club-heading">
        <h2><Scale /> Club comparison</h2>
        <label className="standings-picker">
          <select aria-label="Compare with" value={rival.key} onChange={e => setRival(e.target.value)}>
            {groups.map(group => (
              <optgroup label={group.name} key={group.name}>
                {group.rows.filter(row => !row.own).map(row => <option key={row.key} value={row.key}>{row.team}</option>)}
              </optgroup>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      <div className="standings-match" aria-live="polite">
        {[own, rival].map(row => (
          <span key={row.key}>
            <ClubLogo src={row.logo} abbreviation={row.abbr} />
            <b>{row.abbr || row.team}</b> {row.record}
          </span>
        ))}
      </div>
      {metrics.length >= 3 && (
        <StandingsRadar
          axes={metrics}
          own={own}
          rival={rival}
          rivalIndex={rivalIndex}
          focusAxis={activeAxis}
          setFocusAxis={setFocusAxis}
        />
      )}
      <ChartSurface key={rival.key} className="standings-bars">
        {metrics.map(({ label, left, right, format }, i) => (
          <div
            key={label}
            className="standings-metric"
            data-active={activeAxis === i}
            onPointerEnter={() => setFocusAxis(i)}
            onPointerLeave={() => setFocusAxis(prev => prev === i ? null : prev)}
          >
            <b>{format(left)}</b> {label} <b>{format(right)}</b>
            <span style={{ '--delay': i * 60 + 'ms' }}>
              <i style={{ width: left / (left + right || 1) * 100 + '%' }} />
              <i style={{ width: right / (left + right || 1) * 100 + '%' }} />
            </span>
          </div>
        ))}
        {!metrics.length && <p className="club-caption">No shared metrics available for these teams.</p>}
      </ChartSurface>
    </section>
  )
}

function StandingsTable({ group, columns, sort, sortBy }) {
  const rows = sortStandings(group.rows, sort.key, sort.direction)
  const Arrow = sort.direction === 'ascending' ? ArrowUp : ArrowDown
  return (
    <section className="standings-division">
      <h3>{group.name}</h3>
      <div className="standings-scroll" role="region" aria-label={`${group.name} standings table`} tabIndex={0}>
        <table>
          <caption className="sr-only">{group.name} standings</caption>
          <thead>
            <tr>
              <th scope="col">Team</th>
              {columns.map(([key, short, label]) => (
                <th scope="col" key={key} aria-sort={key === sort.key ? sort.direction : undefined}>
                  <button type="button" onClick={() => sortBy(key)} title={label} aria-label={`Sort by ${label}`}>
                    {key === sort.key && <Arrow size={12} />}{short}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.key} data-own={row.own}>
                <th scope="row">
                  <span className="standings-team">
                    <ClubLogo src={row.logo} abbreviation={row.abbr} />
                    <span>{row.team}</span>
                    <b aria-label={row.team}>{row.abbr || row.team}</b>
                  </span>
                </th>
                {columns.map(([key]) => (
                  <td key={key} data-sorted={key === sort.key}
                    data-sign={key === 'margin' ? Math.sign(row.values.margin) : undefined}>
                    {row.text[key] ?? row.values[key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
