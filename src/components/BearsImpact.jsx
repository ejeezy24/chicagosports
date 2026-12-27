import { useId, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Zap } from 'lucide-react'
import { getBearsAnalytics } from '../api.js'
import { hasNewerCompletedWeek, mergeImpactArchives } from '../bearsAnalytics.js'
import { useAsync } from '../useAsync.js'
import { formatDate } from '../format.js'
import { bestDrive, decodePlays, driveSeries, impactStats, matchImpact, situations } from '../impact.js'
import { DriveReplay } from './DriveReplay.jsx'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import fragment from './impact.frag?raw'
import '../impact.css'

const files = {
  2025: () => import('../impact2025.json'),
  2026: () => import('../impact2026.json'),
}
const pct = n => (n * 100).toFixed(1) + '%'
const signed = (n, digits = 1) => (n > 0 ? '+' : '') + n.toFixed(digits)
const period = n => n === 5 ? 'OT' : 'Q' + n

function Efficiency({ plays, rival }) {
  const [filter, setFilter] = useState('All downs')
  const teams = ['CHI', rival].map((name, i) => ({ name, ...impactStats(plays, i === 0, filter) }))
  const metrics = [
    ['epa', 'EPA / play', n => signed(n, 2)],
    ['success', 'Success', pct],
    ['explosive', 'Explosive', pct],
    ['proe', 'Pass vs expected', n => signed(n * 100) + ' pp'],
  ]
  return <div className="impact-stats">
    <div className="impact-head">
      <h4>Offensive efficiency</h4>
      <select aria-label="Down or field position" value={filter} onChange={e => setFilter(e.target.value)}>
        {Object.keys(situations).map(label => <option key={label}>{label}</option>)}
      </select>
    </div>
    <div className="impact-values">
      {metrics.map(([key, label, format]) => <div key={key}>
        <small>{label}</small>
        {teams.map(t => <span key={t.name}>{t.name} <b>{t[key] == null ? '—' : format(t[key])}</b></span>)}
      </div>)}
    </div>
    <details>
      <summary>{teams.map(t => t.name + ' ' + t.count).join(' · ')} plays · About the data</summary>
      <p>Each step is the Bears’ win probability after a recorded play, using the nflverse game model without betting lines. The change uses that play’s pre-snap probability. Plays without a model estimate, nullified plays and kneel-downs can leave gaps. The last point may precede the final whistle.</p>
      <p>Efficiency covers runs and dropbacks with expected points added (EPA), including sacks and scrambles. It excludes kicks, spikes, kneels and two-point tries. Success means positive EPA. Explosive plays gain at least 10 yards on a run or 20 on a dropback.</p>
      <p>Pass vs expected compares dropback rate with the nflverse expected pass rate in percentage points (pp), using plays with an estimate. Early downs are first and second. The red zone is inside the opponent’s 20, including the 20.</p>
    </details>
  </div>
}

function Probability({ plays, rival, peak, index, setIndex, onDrive }) {
  const id = useId()
  const last = plays.length - 1
  const selected = plays[index]
  const x = index / last
  const { points, values, quarters } = useMemo(() => ({
    points: plays.map((p, i) => i * 100 / last + ',' + (1 - p.after) * 100).join(' '),
    values: Float32Array.from(plays, p => p.after),
    quarters: plays.flatMap((p, i) => p.quarter !== plays[i - 1]?.quarter ? [{ at: 100 * i / last, label: period(p.quarter) }] : []),
  }), [plays, last])
  function scrub(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    setIndex(Math.max(0, Math.min(last, Math.round((event.clientX - rect.left) * last / rect.width))))
  }
  function move(event) {
    const keys = { Home: 0, End: last, ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1 }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    setIndex(Math.max(0, Math.min(last, keys[event.key])))
  }
  const time = period(selected.quarter) + ' · ' + selected.clock
  const change = signed(selected.swing * 100) + ' pp'
  const down = ['', '1st', '2nd', '3rd', '4th'][selected.down]
  const situation = selected.type && down
    ? (selected.bears ? 'CHI' : rival) + ' · ' + down + ' & ' + selected.distance + ' · ' + signed(selected.epa, 2) + ' EPA'
    : 'Play ' + (index + 1) + ' of ' + plays.length
  const description = selected.description.replace(/([A-Z])\.(?=[A-Z])/g, '$1. ') + (selected.yards == null ? '' : ' · ' + selected.yards + ' yd')
  return <div className="impact-view">
    <div className="impact-plot" role="slider" tabIndex={0} aria-label="Bears play by play" aria-valuemin={1} aria-valuemax={plays.length}
      aria-valuenow={index + 1} aria-valuetext={[time, situation, description, pct(selected.after), change].join(', ')}
      onPointerDown={scrub} onPointerMove={scrub} onKeyDown={move}>
      {plays.length <= 192 && <ShaderCanvas fragment={fragment} uniforms={{ uWP: values, uLast: last, uFocus: [x, selected.after] }} />}
      {[100, 75, 50, 25, 0].map(n => <span key={n} className="impact-rule" style={{ bottom: n + '%' }}><i>{n}%</i></span>)}
      {quarters.map(q => <span key={q.label} className="impact-q" style={{ left: q.at + '%' }}><i>{q.label}</i></span>)}
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
          <stop offset=".5" stopColor="#55e5ff" /><stop offset=".5" stopColor="#ff9850" />
        </linearGradient></defs>
        <polygon points={'0,50 ' + points + ' 100,50'} fill={'url(#' + id + ')'} opacity=".21" />
        <polyline points={points} fill="none" stroke={'url(#' + id + ')'} strokeWidth="2.3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="impact-guide" style={{ left: x * 100 + '%' }}><i style={{ bottom: pct(selected.after) }} /></span>
    </div>
    <div className="impact-detail">
      <div className="impact-head"><b>{time}</b><span>CHI {selected.scored}–{selected.allowed} {rival}</span></div>
      <div className="impact-readout"><strong>{pct(selected.after)}</strong><b data-loss={selected.swing < 0}>{change}</b></div>
      <div className="impact-description"><small>{situation}</small>{description}</div>
      <div className="impact-controls">
        <button aria-label="Previous play" disabled={!index} onClick={() => setIndex(index - 1)}><ChevronLeft size={16} /></button>
        <button onClick={() => setIndex(peak)}><Zap size={14} />Biggest swing</button>
        <button aria-label="Next play" disabled={index === last} onClick={() => setIndex(index + 1)}><ChevronRight size={16} /></button>
      </div>
      {selected.drive && <button className="drive-link" onClick={onDrive}>View drive #{selected.drive} <ChevronRight size={15} /></button>}
    </div>
  </div>
}

function GameView({ plays, rival, results }) {
  const drives = useMemo(() => driveSeries(plays, results), [plays, results])
  const peak = plays.reduce((best, p, i) => Math.abs(p.swing) > Math.abs(plays[best].swing) ? i : best, 0)
  const [index, setIndex] = useState(peak)
  const [replay, setReplay] = useState(false)
  const [visitedDrive, setVisitedDrive] = useState(false)
  const top = bestDrive(drives.filter(d => d.bears)) ?? bestDrive(drives)
  function openDrive(fromSnap) {
    if (!fromSnap && (!visitedDrive || !plays[index].drive)) setIndex(top.snaps.at(-1).index)
    setVisitedDrive(true)
    setReplay(true)
  }
  return <>
    {top && <div className="drive-mode" role="group" aria-label="Play chart">
      <button aria-pressed={!replay} onClick={() => setReplay(false)}>Win probability</button>
      <button aria-pressed={replay} onClick={() => openDrive(false)}>Drive replay</button>
    </div>}
    {replay ? <DriveReplay drives={drives} rival={rival} selected={plays[index]} onSelect={setIndex}
      onProbability={() => setReplay(false)} /> :
      <Probability plays={plays} rival={rival} peak={peak} index={index} setIndex={setIndex} onDrive={() => openDrive(true)} />}
  </>
}

export default function BearsImpact({ season, games }) {
  const base = useAsync(async () => (await files[season]?.())?.default ?? null, [season])
  const needsLive = !base.loading && season >= 2025 && hasNewerCompletedWeek(games, Object.keys(base.data?.games ?? {}))
  const live = useAsync(({ fresh }) => needsLive ? getBearsAnalytics('impact', season, { fresh }) : Promise.resolve(null), [season, needsLive])
  const data = useMemo(() => mergeImpactArchives(base.data, live.data), [base.data, live.data])
  const [week, setWeek] = useState(null)
  const matches = matchImpact(games, data).reverse()
  const game = matches.find(g => String(g.week) === week) ?? matches[0]
  const rows = data?.games[game?.week]?.plays
  const plays = useMemo(() => rows && decodePlays(rows), [rows])
  if (!data && (base.error || live.error)) return <button className="analytics-link" onClick={base.error ? base.retry : live.retry}>Retry win probability</button>
  if (!plays) return null
  const latestWeek = matches[0]?.week
  const capturedAt = data?.meta?.capturedAt
  const coverageText = [
    latestWeek != null ? `Play-by-play through Week ${latestWeek}` : 'Play by play',
    capturedAt ? `captured ${formatDate(capturedAt)}` : null,
  ].filter(Boolean).join(' · ')
  return <section className="impact-card" aria-label="Bears win probability">
    <div className="impact-head">
      <div><small>Chicago Bears · {coverageText}</small><h3>Game breakdown</h3></div>
      <select aria-label="Win probability game" value={game.week} onChange={e => setWeek(e.target.value)}>
        {matches.map(g => <option key={g.week} value={g.week}>Week {g.week} {g.home ? 'vs' : '@'} {g.opponent.abbr} · {g.result} {g.ourScore}–{g.theirScore}</option>)}
      </select>
    </div>
    <GameView key={game.week} results={data.games[game.week].drives} plays={plays} rival={game.opponent.abbr} />
    <Efficiency plays={plays} rival={game.opponent.abbr} />
  </section>
}
