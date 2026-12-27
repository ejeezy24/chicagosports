import { useEffect, useMemo, useState } from 'react'
import { Activity, ChevronDown, ChevronLeft, ChevronRight, Crosshair, Pause, Play } from 'lucide-react'
import { getBearsAnalytics } from '../api.js'
import { hasNewerCompletedWeek, joinPassingToSchedule, mergePassingWeeks } from '../bearsAnalytics.js'
import { useAsync } from '../useAsync.js'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { PassDensity } from './PassDensity.jsx'
import { layoutThrows, lanes, results, zoneTotals } from '../passingStats.js'
import passing from '../passing.json'
import '../passing.css'

const keyOf = q => q.id + '-' + q.name
const signed = (value, digits = 2) => (value > 0 ? '+' : '') + value.toFixed(digits)
const pct = value => value.toFixed(1) + '%'
const metrics = [
  ['time', 'Time to throw', 2, ' s'],
  ['depth', 'Intended air yards', 1, ' yd'],
  ['tight', 'Tight-window rate', 1, '%'],
  ['distance', 'Longest air distance', 1, ' yd'],
]

function describe([lane, depth, result, receiver, q, time, yards, epa]) {
  const stamp = (q === 5 ? 'OT' : 'Q' + q) + ' ' + time
  const gain = result === 'TD' || result === 'C' ? ' · ' + yards + ' yd gain' : ''
  const title = stamp + ' · ' + results[result] + (receiver ? ' · ' + receiver.replace('.', '. ') : '')
  const info = lanes[lane] + ' · ' + depth + ' air yd' + gain + ' · ' + signed(epa) + ' EPA'
  return { title, info }
}

function ThrowMap({ throws, attempts }) {
  const [index, setIndex] = useState(throws.length - 1)
  const [playing, setPlaying] = useState(false)
  const { marks, lines, y } = useMemo(() => layoutThrows(throws), [throws])
  const current = describe(throws[index])
  const last = throws.length - 1
  const mark = marks[index]
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (index >= last) setPlaying(false)
      else setIndex(index + 1)
    }, 1350)
    return () => clearTimeout(timer)
  }, [playing, index, last])
  function pick(next) {
    setPlaying(false)
    setIndex(Math.min(last, Math.max(0, next)))
  }
  function hit(event) {
    if (playing && event.type !== 'click') return
    const box = event.currentTarget.getBoundingClientRect()
    let nearest = event.type === 'click' ? 28 : 14
    let choice
    marks.forEach((point, i) => {
      const gap = Math.hypot(box.left + point.x * box.width / 100 - event.clientX, box.top + point.y * box.height / 100 - event.clientY)
      if (gap < nearest) { nearest = gap; choice = i }
    })
    if (choice != null) pick(choice)
  }
  function move(event) {
    const keys = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: last }
    if (Object.hasOwn(keys, event.key)) {
      event.preventDefault()
      pick(keys[event.key])
    }
  }
  return <>
    <div className="pass-key">
      {Object.entries(results).map(([key, label]) => <span key={key}><i className="pass-glyph" data-result={key} />{label}</span>)}
    </div>
    <ChartSurface className="pass-field">
      <div className="pass-lanes"><span>Left</span><span>Middle</span><span>Right</span></div>
      <div className="pass-surface" role="slider" tabIndex={0} aria-label="Charted throw"
        aria-valuemin={1} aria-valuemax={throws.length} aria-valuenow={index + 1}
        aria-valuetext={current.title + ' · ' + current.info}
        onKeyDown={move} onClick={hit} onMouseMove={hit}>
        {lines.map(depth => <div aria-hidden="true" className="pass-yard" data-los={depth === 0}
          key={depth} style={{ top: y(depth) + '%' }}><b>{depth || 'LOS'}</b><b>{depth || 'LOS'}</b></div>)}
        <i className="pass-guide" key={'guide' + index} style={{
          left: mark.x + '%', top: Math.min(mark.y, y(0)) + '%', height: Math.abs(mark.y - y(0)) + '%',
        }} />
        {marks.map((p, i) => <span key={i} className="pass-spot" data-active={i === index}
          data-future={playing && i > index} style={{ top: p.y + '%', left: p.x + '%', '--step': i }}>
          <i className="pass-glyph" data-result={throws[i][2]} />
        </span>)}
      </div>
    </ChartSurface>
    <div className="throw-details">
      <div>
        <b>{current.title}</b>
        <span>{current.info}</span>
      </div>
      <div className="throw-controls">
        <button aria-label="Previous throw" disabled={index === 0} onClick={() => pick(index - 1)}><ChevronLeft /></button>
        <button aria-label={playing ? 'Pause playback' : 'Play throws'} onClick={() => {
          if (!playing && index === last) setIndex(0)
          setPlaying(!playing)
        }}>{playing ? <Pause /> : <Play fill="currentColor" />}</button>
        <button aria-label="Next throw" disabled={index === last} onClick={() => pick(index + 1)}><ChevronRight /></button>
      </div>
    </div>
    <p className="passing-note">{throws.length} of {attempts} charted · Depth shows air yards from the line of scrimmage. Marks are spread within reported lanes.</p>
  </>
}

function Zones({ throws }) {
  const zones = zoneTotals(throws)
  const [active, setActive] = useState(() => zones.findIndex(z => z.attempts === Math.max(...zones.map(v => v.attempts))))
  const zone = zones[active]
  return <>
    <div className="pass-key"><span>EPA per throw</span><span>−1 or less</span><i className="pass-scale" /><span>+1 or more</span></div>
    <ChartSurface className="zone-field">
      <div className="pass-lanes"><span>Left</span><span>Middle</span><span>Right</span></div>
      <div className="zone-grid">
        {zones.map(({ side, label, attempts, caught, epa }, i) =>
          <button key={i} disabled={!attempts} aria-pressed={i === active}
            aria-label={lanes[side] + ' ' + label + ' air yards, ' + (attempts ? signed(epa) + ' EPA per throw, ' + caught + ' of ' + attempts + ' complete' : 'no throws')}
            onFocus={() => setActive(i)} onClick={() => setActive(i)} onMouseEnter={() => attempts && setActive(i)}
            style={{ '--step': i, '--tone': epa >= 0 ? '3,173,133' : '217,65,91', '--amount': Math.min(.86, .12 + Math.abs(epa) * .74) }}>
            {i % 3 === 0 && <span>{label}</span>}
            {epa == null ? '—' : <>{signed(epa)}<small>{caught}/{attempts}</small></>}
          </button>)}
      </div>
    </ChartSurface>
    <div className="throw-details">
      <div>
        <b>{lanes[zone.side]} · {zone.label} air yards</b>
        <span>{zone.caught} of {zone.attempts} complete · {signed(zone.epa)} EPA per throw</span>
      </div>
    </div>
    <p className="passing-note">Each cell shows expected points added per throw and completions over attempts. A dash means no throws.</p>
  </>
}

function Tracking({ qb, weeks, season, select }) {
  const [preview, setPreview] = useState(null)
  const highlighted = weeks.includes(preview) ? preview : qb
  const completion = 100 * qb.completions / qb.attempts
  const ordered = [...weeks].reverse()
  function locate(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(ordered.length * (event.clientX - rect.left) / rect.width)
    return ordered[Math.min(ordered.length - 1, Math.max(0, index))]
  }
  function choose(event) {
    const index = ordered.indexOf(qb)
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, ArrowUp: index + 1, ArrowDown: index - 1, Home: 0, End: ordered.length - 1 }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    setPreview(null)
    if (ordered[keys[event.key]]) select(keyOf(ordered[keys[event.key]]))
  }
  return <section className="analytics-card chart-card qb-card">
    <div className="analytics-head">
      <h3><Activity />QB tracking</h3>
      <a href={'https://nextgenstats.nfl.com/stats/passing/' + season + '/REG/' + qb.week} target="_blank" rel="noreferrer">NFL Next Gen Stats ↗</a>
    </div>
    <div className="qb-player">
      <strong>#{qb.jersey}</strong>
      <div><h4>{qb.name}</h4>
        <span>{qb.completions}/{qb.attempts} · {qb.yards} YDS · {qb.touchdowns} TD · {qb.picks} INT</span>
      </div>
      <div className="qb-diff"><b className={qb.cpoe < 0 ? 'negative' : 'positive'}>{signed(qb.cpoe, 1)}</b>
        <span>CPOE (pp)</span></div>
    </div>
    <ChartSurface key={keyOf(qb)} className="qb-bars">
      {[[completion, 'Completion'], [qb.expected, 'Expected']].map(([value, text]) =>
        <div key={text}>{text}<i><i style={{ width: value + '%' }} /></i><b>{pct(value)}</b></div>)}
    </ChartSurface>
    <ChartSurface className="qb-trends">
      <div className="qb-trend-key">{preview && highlighted !== qb ? 'Select to view throws' : 'Bears QB performances'} <span>Wk {highlighted.week} · {highlighted.name.split(' ').at(-1)}</span></div>
      {metrics.map(([stat, label, digits, unit]) => {
        const max = Math.max(...ordered.map(w => w[stat])) || 1
        return <div key={stat} className="qb-metric">
          <span>{label}</span>
          <div className="qb-strip" tabIndex={0} role="slider" aria-label={label + ' by game'}
            aria-valuemin={1} aria-valuemax={ordered.length} aria-valuenow={ordered.indexOf(qb) + 1}
            aria-valuetext={'Week ' + qb.week + ' · ' + qb.name + ' · ' + qb[stat].toFixed(digits) + unit}
            onMouseMove={e => setPreview(locate(e))} onMouseLeave={() => setPreview(null)}
            onClick={e => { select(keyOf(locate(e))); setPreview(null) }} onKeyDown={choose}>
            {ordered.map((w, i) => <i key={keyOf(w)}
            data-picked={w === highlighted} style={{ '--height': 100 * w[stat] / max + '%', '--step': i }}
            title={'Week ' + w.week + ' · ' + w.name + ' · ' + w[stat].toFixed(digits) + unit} />)}</div>
          <b>{highlighted[stat].toFixed(digits)}{unit}</b>
        </div>
      })}
    </ChartSurface>
    <details className="qb-notes">
      <summary>Metrics and sources</summary>
      <p>Completion percentage over expectation (CPOE) is the difference between actual and expected completion rates, in percentage points. A tight window means a defender was within one yard at the catch or incompletion.</p>
      <p>Time to throw averages the seconds from snap to release, excluding sacks. Intended air yards average the depth of targets beyond the line. Longest air distance measures the farthest completed throw from release to catch. EPA measures the change in expected points on a play.</p>
      <p>Select a bar to load that game. Bars run from the earliest to the latest tracked Bears QB games. Each row scales from zero to its season high. Only passers with weekly <a href="https://github.com/nflverse/nflverse-data/releases/tag/nextgen_stats">NFL Next Gen Stats</a> appear. The <a href="https://github.com/nflverse/nflverse-data/releases/tag/pbp">nflverse play-by-play</a> chart excludes spikes and throws without a recorded depth or lane.</p>
    </details>
  </section>
}

export default function PassingLab({ games, season }) {
  const [selection, select] = useState('')
  const [view, setView] = useState('Throws')
  const baseWeeks = useMemo(() => passing.seasons[season] ?? [], [season])
  const knownWeeks = useMemo(() => new Set(baseWeeks.map(q => Number(q.week))), [baseWeeks])
  const needsLive = season >= 2025 && hasNewerCompletedWeek(games, knownWeeks)
  const live = useAsync(({ fresh }) => needsLive ? getBearsAnalytics('passing', season, { fresh }) : Promise.resolve(null), [season, needsLive])
  const schedule = useMemo(() => new Map(games.map(g => [String(g.id), g])), [games])
  const weeks = useMemo(() => {
    const matchedBase = baseWeeks.filter(q => schedule.has(q.id))
    const matchedLive = live.data?.weeks ? joinPassingToSchedule(live.data.weeks, games, knownWeeks) : []
    return mergePassingWeeks(matchedBase, matchedLive)
  }, [baseWeeks, games, knownWeeks, live.data, schedule])
  const qb = weeks.find(q => keyOf(q) === selection) ?? weeks[0]
  if (!qb) return null
  const matchup = q => 'Wk ' + q.week + ' · ' + schedule.get(q.id).opponent.abbr
  return <>
    <section className="analytics-card chart-card pass-card">
      <div className="analytics-head">
        <h3><Crosshair />Passing chart</h3>
        <div className="pass-toggle" role="group" aria-label="Passing chart view">
          {['Throws', 'Zones', 'Density'].map(label =>
            <button key={label} aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>)}
        </div>
        <label className="chart-select">
          {matchup(qb)} · {qb.name.split(' ').at(-1)}<ChevronDown size={15} />
          <select aria-label="Passing game and quarterback" value={keyOf(qb)} onChange={e => select(e.target.value)}>
            {weeks.map(q => <option key={keyOf(q)} value={keyOf(q)}>{matchup(q)} · {q.name}</option>)}
          </select>
        </label>
      </div>
      {view === 'Throws' && <ThrowMap attempts={qb.attempts} throws={qb.throws} key={keyOf(qb)} />}
      {view === 'Zones' && <Zones throws={qb.throws} key={keyOf(qb)} />}
      {view === 'Density' && <PassDensity throws={qb.throws} total={qb.attempts} key={keyOf(qb)} />}
    </section>
    <Tracking qb={qb} weeks={weeks} season={season} select={select} />
  </>
}
