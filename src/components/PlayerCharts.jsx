import { useId, useState } from 'react'
import { Activity, ChartLine, ChartNoAxesColumn, ChevronDown, ChevronRight, Radar, Waves } from 'lucide-react'
import { getPlayerLog } from '../api.js'
import { useAsync } from '../useAsync.js'
import { metricName, parsePlayerLog, statNumber, sortPlayers } from '../playerInsights.js'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import wave from './gameWave.frag?raw'
import { ChartSurface } from './AnalyticsCharts.jsx'

const percentage = x => x * 100 + '%'
const numeric = (row, group, key) => statNumber(row.values[group.columns.indexOf(key)])
const format = value => typeof value === 'number' ? value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : value

function Picker({ label, value, onChange, options, children }) {
  return <label className="chart-select">{children}<ChevronDown size={14} />
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
      {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>
}

function MetricPicker({ group, options, current, change, label }) {
  return <Picker label={label} value={current} onChange={change}
    options={options.map(key => [key, metricName(key, group.name)])}>{metricName(current, group.name)}</Picker>
}

function chartScale(values) {
  const min = Math.min(...values, 0)
  const max = Math.max(...values, 0)
  const raw = (max - min || 4) / 4
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(n => magnitude * n >= raw) * magnitude
  const low = Math.floor(min / step)
  const high = Math.max(Math.ceil(max / step), low + 1)
  return {
    ticks: Array.from({ length: high - low + 1 }, (_, i) => +((i + low) * step).toFixed(2)),
    y: n => (high - n / step) / (high - low),
  }
}

function GamePlot({ rows, stat, label, shader }) {
  const id = useId()
  const [aim, setAim] = useState(null)
  const last = rows.length - 1
  const index = Math.min(last, aim ?? last)
  const values = rows.map(row => row.stats[stat])
  const avg = values.reduce((sum, value) => sum + value, 0) / rows.length
  const { ticks, y } = chartScale(values)
  const dense = shader && rows.length >= 32
  const x = i => dense ? (i + .5) / rows.length : last ? i / last : .5
  const heights = Float32Array.from(values, n => 1 - y(n))
  const points = values.map((val, i) => x(i) * 1000 + ',' + y(val) * 200)
  const visible = new Set(Array.from({ length: Math.min(6, rows.length) }, (_, i) =>
    Math.round(i * last / Math.min(5, last || 1))))
  function locate(e) {
    const box = e.currentTarget.getBoundingClientRect()
    const position = (e.clientX - box.left) / box.width
    const game = dense ? Math.floor(position * rows.length) : Math.round(position * last)
    setAim(Math.min(last, Math.max(0, game)))
  }
  function seek(e) {
    const keys = { Home: 0, End: last, ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1 }
    if (e.key === 'Escape') setAim(null)
    if (!Object.hasOwn(keys, e.key)) return
    e.preventDefault()
    setAim(Math.max(0, Math.min(keys[e.key], last)))
  }
  const unit = label === 'Expected points added' ? 'EPA' : label === 'Runs batted in' ? 'RBI' : label.toLowerCase()
  const display = values[index] === 1 ? unit.replace(/s$/, '') : unit
  const text = rows[index].title + ' · ' + format(values[index]) + ' ' + display
  return <>
    <div className="pi-chart-read">
      <b>{text}</b>
      <span><i />Avg {format(+avg.toFixed(1))}</span>
      {shader && <small>{dense ? 'One bar per game' : rows.length + (last ? ' games' : ' game')}</small>}
    </div>
    <ChartSurface className="pi-game-plot" tabIndex={0} role="slider" aria-label={label + ' by game'}
      aria-valuemin={1} aria-valuemax={rows.length} aria-valuenow={index + 1} aria-valuetext={text}
      onPointerMove={locate} onPointerDown={locate} onPointerLeave={e => { if (e.pointerType !== 'touch') setAim(null) }}
      onKeyDown={seek} onBlur={() => setAim(null)}>
      {ticks.map(t => <span className="pi-tick" key={t} style={{ top: percentage(y(t)) }}><span>{t}</span></span>)}
      <div className="pi-trace">
        {shader && last > 0 && rows.length <= 192 && <ShaderCanvas fragment={wave} uniforms={{
          uHeights: heights, uLast: last, uDense: Number(dense), uZero: 1 - y(0),
          uFocus: [x(index), heights[index]], uInspect: Number(aim != null),
        }} />}
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={shader ? "#36d9fa" : "#1962f7"} stopOpacity={shader ? ".56" : ".29"} />
              {shader && <stop offset="55%" stopColor="#3863ff" stopOpacity=".37" />}
              <stop offset="100%" stopColor="#1962f7" stopOpacity=".012" />
            </linearGradient>
          </defs>
          {dense && values.map((value, i) => <line key={i} x1={x(i) * 1000} x2={x(i) * 1000}
            y1={y(0) * 200} y2={y(value) * 200} stroke={value < 0 ? '#ff9557' : '#3dd1f4'}
            strokeWidth={800 / rows.length} />)}
          {!dense && last > 0 && <>
            <polygon points={[...points, '1000,' + y(0) * 200, '0,' + y(0) * 200].join(' ')} fill={'url(#' + id + ')'} />
            <polyline points={points.join(' ')} fill="none" strokeLinejoin="round" strokeLinecap="round" stroke="currentColor" strokeWidth="2.7" vectorEffect="non-scaling-stroke" />
          </>}
        </svg>
        <div className="pi-mean" style={{ top: percentage(y(avg)) }} />
        {rows.length <= 24 && values.map((n, i) => <i key={i} style={{ left: percentage(x(i)), top: percentage(y(n)) }} />)}
        {aim != null && <span className="pi-cursor" style={{ left: percentage(x(index)) }} />}
        {aim != null && <span className="pi-value" data-low={y(values[index]) < .25}
          style={{ left: 'clamp(16px, ' + percentage(x(index)) + ', 100% - 16px)', top: percentage(y(values[index])) }}>
          {format(values[index])}
        </span>}
        <i className="pi-active" style={{ left: percentage(x(index)), top: percentage(y(values[index])) }} />
      </div>
      {[...visible].map((i, slot) => <span key={i} className="pi-tick-x" data-current={i === index}
        data-skip={visible.size > 4 && slot % 2 === 1} style={{ left: percentage(x(i)) }}>{rows[i].label}</span>)}
    </ChartSurface>
  </>
}

export function GameChart({ team, player, group, season, fallback, shader, setShader }) {
  const [selected, choose] = useState(null)
  const [count, setCount] = useState(team.league === 'mlb' ? 20 : 0)
  const state = useAsync(async () => {
    if (player.log) return player.log
    const data = await getPlayerLog(team, season, player.id, group.name)
    return parsePlayerLog(data, team, season, group.name)
  }, [team.key, season, player.id, group.name])
  const log = player.log ?? state.data ?? []
  const options = [...new Set(log.flatMap(row => Object.keys(row.stats)))].filter(key => log.some(row => row.stats[key] != null))
  const metric = options.includes(selected) ? selected : options[0]
  if (!metric && !state.loading) return fallback
  const rows = log.filter(row => row.stats[metric] != null).slice(-count)
  return <section className="analytics-card pi-chart" data-shader={shader}>
    <div className="analytics-head">
      <div className="pi-chart-title">
        <h3><Activity />Game log</h3>
        {metric && <div className="pi-view" role="group" aria-label="Game log view">
          <button aria-label="Shader view" title="Shader view" aria-pressed={shader} onClick={() => setShader(true)}>
            <Waves size={16} /> Shader
          </button>
          <button aria-label="Line view" title="Line view" aria-pressed={!shader} onClick={() => setShader(false)}>
            <ChartLine size={16} /> Line
          </button>
        </div>}
      </div>
      {metric && <div className="pi-actions">
        <MetricPicker group={group} options={options} current={metric} label="Game log metric" change={choose} />
        {log.length > 5 && <Picker label="Game log range" value={count} onChange={v => setCount(+v)}
          options={[[0, 'All games'], ...[5, 10, 20].filter(n => n < log.length).map(n => [n, 'Last ' + n])]}>
          {count && count < log.length ? 'Last ' + count : 'All games'}
        </Picker>}
      </div>}
    </div>
    {rows.length ? <GamePlot key={[metric, count, player.id, rows.length].join('-')} rows={rows} stat={metric} shader={shader} label={metricName(metric, group.name)} />
      : <div className="skeleton pi-wait" aria-label="Loading game log" />}
  </section>
}

export function Leaders({ group, player, onPick }) {
  const [metric, choose] = useState(group.metrics[0])
  const key = group.metrics.includes(metric) ? metric : group.metrics[0]
  const column = group.columns.indexOf(key)
  const ranked = sortPlayers(group.rows, column).filter(row => statNumber(row.values[column]) != null)
  const max = Math.max(1, ...ranked.map(row => Math.abs(statNumber(row.values[column]))))
  return <section className="analytics-card pi-leaders">
    <div className="analytics-head">
      <h3><ChartNoAxesColumn />Team leaders</h3>
      <MetricPicker group={group} options={group.metrics} current={key} label="Leaderboard metric" change={choose} />
    </div>
    <ChartSurface className="pi-ranking" key={key}>
      {ranked.slice(0, 6).map((row, index) => {
        const amount = statNumber(row.values[column])
        return <button key={row.id} aria-pressed={row.id === player.id} onClick={() => onPick(row)}>
          <span>{index + 1}</span><b>{row.name}</b>
          <i><i style={{ width: percentage(Math.abs(amount) / max), '--rank': index }} data-negative={amount < 0} /></i>
          <strong>{row.values[column]}</strong><ChevronRight size={15} />
        </button>
      })}
    </ChartSurface>
    <p>{metricName(key, group.name)} · {ranked.length} players ranked high to low</p>
  </section>
}

const radial = (i, count, radius) => {
  const angle = i * 2 * Math.PI / count
  return [120 + radius * Math.sin(angle), 100 - radius * Math.cos(angle)]
}

function RadarChart({ axes, group, player, rival }) {
  const polygon = r => axes.map((_, i) => radial(i, axes.length, r).join(',')).join(' ')
  function playerArea(row) {
    return axes.map((axis, i) => {
      const score = numeric(row, group, axis)
      const max = Math.max(...group.rows.map(p => numeric(p, group, axis) ?? 0))
      return radial(i, axes.length, score / max * 72).join(',')
    }).join(' ')
  }
  return <ChartSurface className="pi-radar" key={player.id + '-' + rival.id}>
    <svg viewBox="0 0 240 200" aria-hidden="true">
      {[72, 54, 36, 18].map(r => <polygon points={polygon(r)} key={r} fill="#f4f8ff" stroke="#cedaee" />)}
      {axes.map((axis, i) => {
        const [x, y] = radial(i, axes.length, 72)
        const [tx, ty] = radial(i, axes.length, 92)
        return <g key={axis}><line x1="120" y1="100" x2={x} y2={y} stroke="#d5dfed" />
          <text x={tx} y={ty + 4} textAnchor="middle">{axis}</text></g>
      })}
      {[rival, player].map(row => <polygon className="pi-shape" key={row.id}
        points={playerArea(row)} fillOpacity=".22" strokeWidth="2" strokeLinejoin="round" />)}
    </svg>
  </ChartSurface>
}

export function Compare({ player, group }) {
  const [against, setAgainst] = useState(null)
  const choices = group.rows.filter(row => row.id !== player.id)
  const rival = choices.find(p => String(p.id) === against) ?? choices[0]
  if (!rival) return null
  const axes = group.metrics.filter(key => {
    const both = [player, rival].map(row => numeric(row, group, key))
    return both.every(n => n != null && n >= 0) && both.some(n => n > 0)
  }).slice(0, 5)
  return <section className="analytics-card pi-compare">
    <div className="analytics-head">
      <h3><Radar />Head to head</h3>
      <Picker label="Compare with" value={rival.id} onChange={setAgainst}
        options={choices.map(p => [p.id, p.name])}>{rival.name}</Picker>
    </div>
    <div className="pi-compare-body">
      {axes.length >= 3 && <RadarChart axes={axes} group={group} player={player} rival={rival} />}
      <div className="pi-versus">
        <div><b>{player.name}</b><b>{rival.name}</b></div>
        {(axes.length >= 3 ? axes : group.metrics.slice(0, 5)).map(key => <div key={key}>
          <strong>{player.values[group.columns.indexOf(key)]}</strong>
          <span title={metricName(key, group.name)}>{key}</span>
          <strong>{rival.values[group.columns.indexOf(key)]}</strong>
        </div>)}
      </div>
    </div>
    <p>{axes.length >= 3 ? 'Each axis runs from zero to the highest value on this team.' : 'Regular-season statistics for the selected players.'}</p>
  </section>
}
