import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChartColumn, ChevronDown, ChevronRight, ListOrdered, Radar, Search, UserRound } from 'lucide-react'
import { getPlayerDirectory, getRoster, savedFootballPlayers, usesArchiveData } from '../api.js'
import { loadTeamArchiveSnapshots } from '../archiveSnapshots.js'
import { playerCareer, playerNameKey } from '../careers.js'
import { rosterGroups } from '../espn.js'
import { mlbRosterGroups, nbaRosterGroups, nflRosterGroups, nhlRosterGroups } from '../players.js'
import { metricName, playerGroups, sortPlayers, statNumber } from '../playerInsights.js'
import { sportsReference } from '../references.js'
import { seasonLabel } from '../seasons.js'
import { useAsync } from '../useAsync.js'
import { ErrorState, Loading, Panel } from './ui.jsx'
import { findPlayerBio, PlayerProfile, samePlayer } from './PlayerProfile.jsx'
import { PlayerComparison } from './PlayerComparison.jsx'
import { GameChart, Leaders } from './PlayerCharts.jsx'
import { PlayerTracking } from './PlayerTracking.jsx'
import { ChartSurface } from './AnalyticsCharts.jsx'
import '../player-insights.css'

function rosterGroupsFrom(data, team, season) {
  if (!data) return []
  if (!usesArchiveData(team, season)) return rosterGroups(data)
  if (team.sport === 'baseball') return mlbRosterGroups(data, season)
  if (team.sport === 'hockey') return nhlRosterGroups(data, season)
  if (team.sport === 'football') return nflRosterGroups(data, team.abbr, season)
  if (team.sport === 'basketball') return nbaRosterGroups(data)
  return []
}

export default function Players({ team, season, focusName }) {
  // Roster portraits and the optional career archive should never hold up stats.
  const stats = useAsync(() => getPlayerDirectory(team, season), [team.key, season])
  const snapshot = useAsync(() => team.key === 'bears' && [2025, 2026].includes(season)
    ? savedFootballPlayers(season) : null, [team.key, season])
  const roster = useAsync(async () => rosterGroupsFrom(await getRoster(team, season), team, season), [team.key, season])
  const data = stats.data ?? snapshot.data
  const groups = useMemo(() => playerGroups(data, team), [data, team])
  if (!data && stats.loading) return <section className="analytics-card"><Loading /></section>
  if (!data && stats.error) return <ErrorState error={stats.error} what="player statistics" onRetry={stats.retry} />
  if (!groups.length) return <Panel title={seasonLabel(team, season) + ' player statistics'}>
    <div className="state">{team.league === 'nfl' && season < 1999
      ? 'Individual Bears statistics begin in 1999. Roster and team results are available for this season.'
      : 'No player statistics published for this season.'}</div>
  </Panel>
  return <Directory team={team} season={season} focusName={focusName} data={data} groups={groups} roster={roster.data} />
}

function PlayerFile({ team, season, player, bio, groups, currentData, close, compare }) {
  const archive = useAsync(async () => {
    const files = await loadTeamArchiveSnapshots(team)
    if (team.key !== 'bears') return files
    const withCurrent = currentData && !files.some(f => f.season === currentData.season)
      ? [...files, currentData]
      : files
    const recent = await Promise.all([2026, 2025].filter(year => !withCurrent.some(f => f.season === year)).map(async year => {
      const players = await savedFootballPlayers(year).catch(() => null)
      return players ? { season: year, players } : null
    }))
    return withCurrent.concat(recent.filter(Boolean)).sort((a, b) => b.season - a.season)
  }, [team.key, currentData?.season, currentData?.players?.through])
  const dialog = useRef(null)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog className="pi-file" ref={dialog} onCancel={close} aria-label={player.name + ' player file'}
    onClick={e => { if (e.target === dialog.current) close() }}>
    <PlayerProfile team={team} season={season} player={player} bio={bio} groups={groups}
      career={playerCareer(team, archive.data ?? [], player)} onClose={close} onCompare={compare} />
  </dialog>
}

function Directory({ team, season, focusName, data, groups, roster }) {
  const [shader, setShader] = useState(true)
  const [selection, setSelection] = useState(() => {
    const result = focusName && directoryEntries(groups).find(({ row }) => samePlayer(row, { name: focusName }))
    return result ? { group: result.group.name, id: result.row.id, name: result.row.name } : {}
  })
  const [fileOpen, showFile] = useState(!!focusName && !selection.group)
  const group = groups.find(g => g.name === selection.group)
    ?? groups[0]
  const player = group.rows.find(p => samePlayer(p, selection)) ?? group.rows[0]
  const bio = findPlayerBio(roster, player)
  const featured = { ...player, jersey: bio?.jersey ?? player.jersey, position: bio?.position ?? player.position,
    headshot: bio?.headshot ?? player.headshot ?? (team.league === 'mlb' ? 'https://midfield.mlbstatic.com/v1/people/' + player.id + '/spots/240' : null) }
  const wrapper = useRef(null)
  const comparison = useRef(null)
  const [pair, setPair] = useState([null, null])
  const single = group.rows.length === 1
  const reference = usesArchiveData(team, season) ? sportsReference(team, season) : null
  const source = team.league === 'nfl' ? 'nflverse' : team.league === 'mlb' ? 'MLB StatsAPI'
    : data.skaters ? 'NHL' : data.players ? 'NBA Stats' : 'ESPN'
  function compare() {
    showFile(false)
    setPair(current => [null, current[1]])
    requestAnimationFrame(() => {
      comparison.current?.focus({ preventScroll: true })
      comparison.current?.scrollIntoView({ block: 'start' })
    })
  }
  function changeGroup(name) {
    const first = groups.find(g => g.name === name).rows[0]
    setSelection({ group: name, name: first.name, id: first.id })
    setPair(current => current.map(side => side && { key: side.key }))
  }
  function pick(row, category = group.name) {
    setPair(current => [null, category !== group.name && current[1] ? { key: current[1].key } : current[1]])
    setSelection({ name: row.name, id: row.id, group: category })
    if (wrapper.current.getBoundingClientRect().top < -75) wrapper.current.scrollIntoView({ block: 'start' })
  }
  const filePlayer = fileOpen && !selection.group && focusName && !samePlayer(player, selection) ? { name: focusName } : featured
  return <div className="pi" ref={wrapper}>
    <div className="pi-toolbar">
      {groups.length > 1 ? <div className="pi-categories" role="group" aria-label="Stat categories">
        {groups.map(g => <button key={g.name} aria-pressed={g === group} onClick={e => {
          e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })
          if (g !== group) pick(g.rows[0], g.name)
        }}>{g.name}</button>)}
      </div> : <h2><ChartColumn size={20} />{group.name} · {seasonLabel(team, season)}</h2>}
      <div className="pi-player-tools">
        <button className="pi-jump" onClick={compare}><Radar size={17} />Compare</button>
        <FindPlayer groups={groups} pick={pick} />
      </div>
    </div>
    <div className="pi-row">
      <Hero player={featured} group={group} team={team} bio={bio} season={season} onPick={pick} onFile={() => showFile(true)} />
      <GameChart key={group.name + player.id} shader={shader} setShader={setShader} team={team} season={season} group={group} player={player}
        fallback={<RankChart group={group} player={player} />} />
    </div>
    <div className="pi-row pi-lower" data-single={single}>
      <PlayerComparison panel={comparison} team={team} season={season} group={group} groups={groups}
        player={player} pair={pair} select={setPair} changeGroup={changeGroup} through={data.through} />
      {!single && <Leaders key={group.name} group={group} player={player} onPick={pick} />}
    </div>
    {team.key === 'bears' && <PlayerTracking key={group.name + player.id} group={group.name} season={season} player={player} through={data.through} />}
    <StatTable key={group.name} group={group} selected={player} pick={pick} roster={roster} />
    <div className="pi-source">
      <span>{seasonLabel(team, season)} regular season · {source}
        {data.through ? ' through Week ' + data.through : ''}
        {data.saved ? ' · Saved ' + new Date(data.saved).toLocaleDateString('en-US', { timeZone: 'America/Chicago' }) : ''}
        {team.league === 'nfl' && data.through ? ' · The leaderboard and table use Chicago games only. EPA measures expected points added.' : ''}
      </span>
      {reference && <a href={reference.url} target="_blank" rel="noreferrer">{reference.label} ↗</a>}
    </div>
    {fileOpen && <PlayerFile team={team} season={season} player={filePlayer} groups={groups}
      currentData={team.key === 'bears' && data?.players?.length ? { season, players: data } : null}
      compare={filePlayer === featured ? compare : undefined} bio={findPlayerBio(roster, filePlayer) ?? filePlayer} close={() => { showFile(false); if (!selection.group) setSelection({ group: group.name }) }} />}
  </div>
}

// A receiver can also have a trick-play passing line. Open the category
// for the player's position when entering through roster links or search.
function directoryEntries(groups) {
  const preferred = { WR: 'Receiving', TE: 'Receiving', QB: 'Passing', RB: 'Rushing', HB: 'Rushing', P: 'Pitching', K: 'Kicking' }
  const entries = new Map()
  for (const group of groups) for (const row of group.rows) {
    if (!entries.has(row.name) || preferred[row.position] === group.name) entries.set(row.name, { row, group })
  }
  return [...entries.values()]
}

function FindPlayer({ groups, pick }) {
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const results = directoryEntries(groups).filter(({ row }) =>
    playerNameKey(row.name).includes(playerNameKey(search))).sort((a, b) => a.row.name.localeCompare(b.row.name))
  function choose({ row, group }) {
    pick(row, group.name)
    setSearch('')
    setOpen(false)
  }
  return <div className="pi-search" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
    <Search size={17} />
    <input type="search" aria-label="Find a player" placeholder="Find a player" autoComplete="off" value={search}
      onChange={e => { setSearch(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
      onKeyDown={e => { if (e.key === 'Enter' && results.length) choose(results[0]) }} />
    {open && <div className="pi-results">
      {results.length ? results.map(({ row, group }) => <button key={row.name}
        onClick={() => choose({ row, group })}>{row.name}<span>{group.name}</span></button>)
        : <span role="status">No matching players</span>}
    </div>}
  </div>
}

function Portrait({ player }) {
  const [failed, setFailed] = useState(false)
  if (failed || !player.headshot) return <span className="pi-monogram">{player.name.split(' ').slice(0, 2).map(n => n[0]).join('')}</span>
  return <img src={player.headshot} alt="" onError={() => setFailed(true)} />
}

const localValue = value => /^-?\d{4,}$/.test(value) ? Number(value).toLocaleString('en-US') : value
function Hero({ team, season, player, bio, group, onFile, onPick }) {
  const parts = player.name.split(' ')
  const hasChoice = group.rows.length > 1
  return <section className="pi-hero" aria-label="Player highlights">
    <div className="pi-identity">
      <div className="pi-portrait"><Portrait key={player.name + player.headshot} player={player} /></div>
      <div className="pi-caption">
        <span>{[player.jersey && '#' + player.jersey, bio?.positionName || player.position, seasonLabel(team, season)].filter(Boolean).join('  ·  ')}</span>
        <label className="pi-name" data-long={Math.max(...parts.map(n => n.length)) > 9}>
          <span>{parts.length > 1 && <>{parts[0]}<br /></>}{parts.slice(parts.length > 1 ? 1 : 0).join(' ')}{hasChoice && <ChevronDown />}</span>
          {hasChoice && <select aria-label="Featured player" value={player.id}
            onChange={e => onPick(group.rows.find(row => String(row.id) === e.target.value))}>
            {group.rows.map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
          </select>}
        </label>
        <button onClick={onFile}><UserRound size={15} />Player profile <ChevronRight size={14} /></button>
      </div>
    </div>
    <div className="pi-kpis">{group.metrics.slice(0, 4).map(key => <div key={key} title={metricName(key, group.name)}>
      <b>{localValue(player.values[group.columns.indexOf(key)])}</b><small>{key}</small>
    </div>)}</div>
  </section>
}

function RankChart({ group, player }) {
  return <section className="analytics-card pi-ranks">
    <div className="analytics-head"><h3><ChartColumn />Team ranks</h3></div>
    <ChartSurface key={player.id}>
      {group.metrics.slice(0, 5).map(key => {
        const i = group.columns.indexOf(key)
        const values = group.rows.map(p => statNumber(p.values[i])).filter(n => n != null)
        const n = statNumber(player.values[i])
        const higher = values.filter(value => value > n).length
        return <div className="pi-rank" key={key}>
          <span>{metricName(key, group.name)}</span><i><i style={{ width: n == null ? '0%' : (1 - higher / values.length) * 100 + '%' }} /></i>
          <b>{n == null ? '—' : higher + 1 + ' / ' + values.length}</b>
        </div>
      })}
    </ChartSurface>
    <p>Highest value first · Game log unavailable for this selection</p>
  </section>
}

function StatTable({ group, selected, pick, roster }) {
  const [sort, setSort] = useState({ index: group.columns.indexOf(group.metrics[0]), descending: true })
  const rows = sortPlayers(group.rows, sort.index, sort.descending)
  const col = group.columns[sort.index]
  const max = Math.max(...rows.map(p => Math.abs(statNumber(p.values[sort.index]) ?? 0)), .01)
  return <section className="analytics-card pi-table">
    <div className="analytics-head">
      <h3><ListOrdered />{group.name} stats</h3><span>{group.rows.length} players</span>
    </div>
    <div className="pi-scroller" role="region" aria-label={group.name + ' statistics'} tabIndex={0}>
      <table className="players-table season">
        <thead><tr><th scope="col">Player</th>
          {group.columns.map((key, i) => {
            const Arrow = i !== sort.index ? ArrowUpDown : sort.descending ? ArrowDown : ArrowUp
            return <th scope="col" key={i} aria-sort={sort.index === i ? sort.descending ? 'descending' : 'ascending' : 'none'}>
              <button onClick={() => setSort({ index: i, descending: sort.index !== i || !sort.descending })}
                title={metricName(key, group.name)}>{key}<Arrow size={12} /></button>
            </th>
          })}
        </tr></thead>
        <tbody>{rows.map(row => <tr key={row.id} data-current={selected.id === row.id}>
          <th scope="row"><button onClick={() => pick(row)}>{row.name}<span>{row.position ?? findPlayerBio(roster, row)?.position}</span></button></th>
          {row.values.map((value, i) => <td key={i} className={sort.index === i ? 'pi-sorted' : undefined}>
            {sort.index === i && <i title={col} style={{ width: Math.abs(statNumber(value) ?? 0) * 100 / max + '%' }} />}
            <span>{localValue(value)}</span>
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </section>
}
