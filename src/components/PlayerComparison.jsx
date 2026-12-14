import { useState } from 'react'
import { ArrowLeftRight, ChevronDown, Radar } from 'lucide-react'
import { getPlayerDirectory, getPlayerLog } from '../api.js'
import { leagueClubs } from '../leagueClubs.js'
import { appearanceRows, gamesPlayed, matchingLogs, playerComparison } from '../playerComparison.js'
import { metricName, parsePlayerLog, playerGroups } from '../playerInsights.js'
import { seasonLabel } from '../seasons.js'
import { useAsync } from '../useAsync.js'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { ComparisonPlot } from './ComparisonPlot.jsx'
import './player-comparison.css'

const rival = { bears: 'GB', cubs: 'CHW', whitesox: 'CHC', bulls: 'MIL', blackhawks: 'STL' }
const display = value => value == null ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: 2 })
const percent = value => value * 100 + '%'
const sameId = (a, b) => a != null && b != null && String(a) === String(b)

function useTeamGroup(team, club, season, group) {
  const local = team.key === club.key
  const state = useAsync(async () => {
    if (local) return null
    const data = await getPlayerDirectory(club, season)
    return { key: club.key, season, groups: playerGroups(data, club), through: data?.through }
  }, [local, club.key, season])
  if (local) return { club, group }
  const fresh = state.data?.key === club.key && state.data?.season === season
  return {
    club, group: fresh ? state.data.groups.find(g => g.name === group.name) : null,
    through: fresh ? state.data.through : null,
    loading: state.loading || (!fresh && !state.error), error: state.error, retry: state.retry,
  }
}

function PlayerPicker({ side, index, clubs, update }) {
  const { club, player, choices, loading, error } = side
  const [missing, setMissing] = useState(null)
  const played = gamesPlayed(side.group, player)
  const suffix = index ? 'B' : 'A'
  return <div className="duel-side">
    <label>
      {club.logo && missing !== club.key && <img src={club.logo} alt="" onError={() => setMissing(club.key)} />}
      <span>{club.name}</span>
      {played && <small>{played} {played === 1 ? 'game' : 'games'}</small>}
      <ChevronDown size={14} />
      <select aria-label={'Player ' + suffix + ' team'} value={club.key} onChange={e => update({ key: e.target.value })}>
        {clubs.map(c => <option key={c.key} value={c.key}>{c.name}</option>)}
      </select>
    </label>
    <label>
      <span>{player?.name ?? (loading ? 'Loading…' : error ? 'Unavailable' : 'No players')}</span>
      <ChevronDown size={16} />
      <select aria-label={index ? 'Compare with' : 'Player A'} value={player?.id ?? ''} disabled={!player}
        onChange={e => update({ key: club.key, id: e.target.value })}>
        {choices.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
  </div>
}

function RadarChart({ axes }) {
  function point(i, radius) {
    const angle = i * 2 * Math.PI / axes.length
    return [120 + radius * Math.sin(angle), 100 - radius * Math.cos(angle)]
  }
  const polygon = distance => axes.map((axis, i) => point(i, distance(axis)).join(',')).join(' ')
  return <ChartSurface className="pi-radar">
    <svg viewBox="0 0 240 200" aria-hidden="true">
      {[72, 54, 36, 18].map(r => <polygon points={polygon(() => r)} key={r} fill="#f4f8ff" stroke="#cedaee" />)}
      {axes.map(({ key }, i) => {
        const [x, y] = point(i, 72)
        const [tx, ty] = point(i, 92)
        return <g key={key}><line x1="120" y1="100" x2={x} y2={y} stroke="#d5dfed" />
          <text x={tx} y={ty + 4} textAnchor="middle">{key}</text></g>
      })}
      {[1, 0].map(side => <polygon className="pi-shape" key={side}
        points={polygon(axis => axis.values[side] / axis.ceiling * 72)}
        fillOpacity=".21" strokeWidth="2" strokeLinejoin="round" />)}
    </svg>
  </ChartSurface>
}

function SeasonComparison({ sides, all, toggle, averages }) {
  const rows = playerComparison(sides, averages)
  const axes = rows.slice(0, 5).filter(row => row.radar)
  const hasRadar = axes.length >= 3
  if (!rows.length) return <p className="duel-empty">These players have no matching statistics for this season.</p>
  const visible = all ? rows : rows.slice(0, 5)
  return <>
    <div className="pi-compare-body">
      {hasRadar && <RadarChart axes={axes} />}
      <ChartSurface className="pi-versus">
        <div>{sides.map(({ player }, i) => <b key={i}>{player.name}</b>)}</div>
        {visible.map(({ key, raw, values, perGame }, i) => {
          const max = Math.max(...values.map(Math.abs))
          const label = metricName(key, sides[0].group.name)
          return <div key={key} style={{ '--order': i }}>
            <strong>{raw[0] ?? '—'}</strong>
            {values.map((value, j) => <i key={j} aria-hidden="true">
              {value != null && max > 0 && <i data-negative={value < 0} style={{ width: percent(Math.abs(value) / max) }} />}
            </i>)}
            <span title={label}>{key}{perGame && '/G'}</span>
            <strong>{raw[1] ?? '—'}</strong>
          </div>
        })}
      </ChartSurface>
    </div>
    <footer>
      <span>{hasRadar ? 'Each axis uses the highest value on either roster.' : 'Regular-season statistics.'}</span>
      {rows.length > 5 && <button className="analytics-link" aria-expanded={all} onClick={toggle}>
        {all ? 'Key stats' : 'All ' + rows.length + ' stats'} <ChevronDown size={15} />
      </button>}
    </footer>
  </>
}

function GameComparison({ sides, season }) {
  const [selected, choose] = useState('')
  const [cursor, seek] = useState(null)
  const [range, setRange] = useState(0)
  const state = useAsync(() => Promise.all(sides.map(async ({ club, group, player }) => {
    if (player.log) return player.log
    const data = await getPlayerLog(club, season, player.id, group.name)
    return parsePlayerLog(data, club, season, group.name)
  })), [season, ...sides.flatMap(s => [s.club.key, s.player.id, s.group.name, s.player.log])])
  if (state.loading) return <p className="duel-empty" role="status">Loading both game logs…</p>
  if (state.error) return <p className="duel-empty" role="status">Couldn’t load the game logs.
    <button className="analytics-link" onClick={state.retry}>Retry</button></p>
  const logs = state.data.map(log => log.slice(-range))
  const options = matchingLogs(state.data)
  const key = options.includes(selected) ? selected : options[0]
  if (!key) return <p className="duel-empty">No shared game log metrics for this pair. Season stats are still available.</p>
  const rows = appearanceRows(logs, key)
  const at = Math.min(rows.length - 1, cursor ?? Math.min(...logs.map(log => log.length)) - 1)
  const label = k => metricName(k, sides[0].group.name)
  return <div className="compare-view duel-games">
    <div>
      <label className="chart-select">{label(key)}<ChevronDown size={14} />
        <select aria-label="Player comparison metric" value={key} onChange={e => choose(e.target.value)}>
          {options.map(k => <option value={k} key={k}>{label(k)}</option>)}
        </select>
      </label>
      {state.data.some(log => log.length > 5) && <label className="chart-select">
        {range ? 'Last ' + range : 'All games'}<ChevronDown size={14} />
        <select aria-label="Player comparison range" value={range}
          onChange={e => { setRange(Number(e.target.value)); seek(null) }}>
          <option value="0">All games</option>
          {[5, 10, 20].filter(n => state.data.some(log => log.length > n)).map(n =>
            <option key={n} value={n}>Last {n}</option>)}
        </select>
      </label>}
      <span>By appearance · Gaps indicate missing games or stats</span>
    </div>
    <ComparisonPlot key={key + ':' + range} rows={rows} at={at} labels={sides.map(s => s.player.name)} onChange={seek} format={display}>
      <strong>Game {at + 1}</strong>
      {logs.map((log, i) => <span key={i}>{log[at]?.title ?? 'No appearance'}</span>)}
    </ComparisonPlot>
  </div>
}

function match(side, id, excluded) {
  const choices = (side.group?.rows ?? []).filter(row => !sameId(row.id, excluded))
  const player = choices.find(row => sameId(row.id, id)) ?? choices[0]
  return { ...side, choices, player }
}

export function PlayerComparison({ team, season, group, groups, player, pair, select, changeGroup, panel, through }) {
  const [games, setGames] = useState(false)
  const [all, setAll] = useState(false)
  const [averages, setAverages] = useState(false)
  const clubs = leagueClubs(team)
  const local = clubs.find(c => c.key === team.key)
  const alternative = group.rows.length === 1 ? clubs.find(c => c.abbr === rival[team.key]) : local
  const first = clubs.find(c => c.key === pair[0]?.key) ?? local
  const second = clubs.find(c => c.key === pair[1]?.key) ?? alternative
  // Keeping each loader paired with its club prevents a swap from clearing
  // either stat line or falling back to the first player on a roster.
  const flip = first.key > second.key
  const a = useTeamGroup(team, flip ? second : first, season, group)
  const b = useTeamGroup(team, flip ? first : second, season, group)
  const [sideA, sideB] = flip ? [b, a] : [a, b]
  const left = match(sideA, pair[0] ? pair[0].id : player.id, pair[0] && !pair[0].id ? pair[1]?.id : null)
  const right = match(sideB, pair[1]?.id, left.player?.id)
  left.choices = left.choices.filter(row => !sameId(row.id, right.player?.id))
  const sides = [left, right]
  const chosen = sides.map(s => ({ key: s.club.key, id: s.player?.id }))
  const ready = sides.every(s => s.player)
  const canAverage = !games && !/per game/i.test(group.name) && sides.every(s => gamesPlayed(s.group, s.player))
  const waiting = sides.some(s => s.loading)
  const failure = sides.find(s => s.error)
  const empty = sides.find(s => !s.player)
  const key = [season, group.name, ...chosen.flatMap(c => [c.key, c.id])].join(':')
  const weeks = sides.map(s => s.club.key === team.key ? through : s.through)
  return <section ref={panel} className="analytics-card pi-compare" aria-label="Player comparison" tabIndex={-1}>
    <div className="analytics-head">
      <h3><Radar />Compare players</h3>
      <div className="duel-modes" role="group" aria-label="Player comparison view">
        <button aria-pressed={!games} onClick={() => setGames(false)}>Season</button>
        <button aria-pressed={games} onClick={() => setGames(true)}>By game</button>
      </div>
    </div>
    <div className="duel-context">
      <span>{team.leagueLabel} · {seasonLabel(team, season)}</span>
      {groups.length > 1 ? <label>{group.name}<ChevronDown size={14} />
        <select aria-label="Player comparison category" value={group.name} onChange={e => changeGroup(e.target.value)}>
          {groups.map(g => <option key={g.name}>{g.name}</option>)}
        </select>
      </label> : <span>{group.name}</span>}
      {canAverage && <label className="duel-average">
        <input type="checkbox" checked={averages} onChange={e => setAverages(e.target.checked)} />Per game
      </label>}
    </div>
    <div className="duel-pickers">
      {sides.map((side, i) => <PlayerPicker key={i} side={side} index={i} clubs={clubs}
        update={entry => select(chosen.map((pick, j) => i === j ? entry : pick))} />)}
      <button className="duel-swap" aria-label="Swap players" title="Swap players" disabled={!ready}
        onClick={() => select([chosen[1], chosen[0]])}><ArrowLeftRight size={17} /></button>
    </div>
    {ready && weeks.every(Boolean) && weeks[0] !== weeks[1] && <p className="duel-cutoffs">
      {sides.map((s, i) => s.club.abbr + ' through Week ' + weeks[i]).join(' · ')}
    </p>}
    {!ready ? <div className="duel-empty" role="status">
      {waiting ? 'Loading player stats…' : failure ? <>
        Couldn’t load {failure.club.name} players. <button className="analytics-link" onClick={failure.retry}>Retry</button>
      </> : empty.group ? 'Choose a different team to compare another player.'
        : 'No ' + group.name.toLowerCase() + ' stats for the ' + empty.club.short + ' this season. Choose another team.'}
    </div> : games ? <GameComparison key={key} sides={sides} season={season} />
      : <SeasonComparison key={key} sides={sides} averages={canAverage && averages} all={all} toggle={() => setAll(!all)} />}
  </section>
}
