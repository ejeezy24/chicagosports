import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react'
import { ChartColumn, ChartSpline, ChevronDown } from 'lucide-react'
import { scoringGroups } from '../analytics.js'
import { formatDate } from '../format.js'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import performanceWave from './performanceWave.frag?raw'
import scoringBars from './scoringBars.frag?raw'

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' })
const signed = n => n > 0 ? '+' + n : String(n)
const dateLabel = game => Number.isFinite(Date.parse(game.date)) ? shortDate.format(new Date(game.date)) : 'TBD'
const percent = n => n * 100 + '%'

// Enter once per mounted plot. Changing a range mounts a fresh plot, while
// polling and moving the cursor keep the same one. Inspecting a point skips
// directly to the complete data, even partway through the initial reveal.
export function ChartSurface({ reveal, children, ...props }) {
  const ref = useRef(null)
  const draw = useEffectEvent(element => reveal?.(element) ?? [])
  useEffect(() => {
    const element = ref.current
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!window.IntersectionObserver || media.matches || !element.animate) {
      element.dataset.entered = 'static'
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || element.dataset.entered) return
      observer.disconnect()
      element.dataset.entered = 'true'
      animations = draw(element)
    })
    let animations = []
    const finish = () => {
      observer.disconnect()
      element.dataset.entered = 'static'
      animations.forEach(animation => animation.cancel())
      animations = []
    }
    observer.observe(element)
    element.addEventListener('pointerenter', finish, { once: true })
    element.addEventListener('focusin', finish, { once: true })
    media.addEventListener('change', finish)
    return () => {
      finish()
      delete element.dataset.entered
      element.removeEventListener('pointerenter', finish)
      element.removeEventListener('focusin', finish)
      media.removeEventListener('change', finish)
    }
  }, [])
  return <div {...props} ref={ref}>{children}</div>
}

function traceLine(element, data, scale) {
  if (data.length < 2) return []
  const timing = { duration: 1020, easing: 'cubic-bezier(.22,.46,.32,1)' }
  // One keyframe per actual final. Equal x spacing and shared timing put the
  // marker exactly on the visible edge even when the chart changes aspect.
  const points = data.map((row, i) => ({
    left: percent(i / (data.length - 1)),
    top: percent(scale.y(row.net)),
  }))
  return [
    element.querySelector('.trend-layer').animate([
      { clipPath: 'inset(-8px 100% -8px -8px)' },
      { clipPath: 'inset(-8px 0% -8px -8px)' },
    ], timing),
    element.querySelector('.plot-dot.actual').animate(points, timing),
  ]
}

// Round to a readable interval without assuming the units or length of a season.
function axis(min, max) {
  const range = max - min || 1
  const scale = 10 ** Math.floor(Math.log10(range / 5))
  const step = Math.max(1, scale * [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(k => k * scale >= range / 5))
  const low = Math.floor(min / step)
  const high = Math.max(low + 1, Math.ceil(max / step))
  const ticks = Array.from({ length: high - low + 1 }, (_, i) => (low + i) * step)
  return { ticks, y: value => (high - value / step) / (high - low) }
}

function ChartHead({ icon: Icon, title, label, value, choices, onChange }) {
  const options = Object.entries(choices).sort(([a], [b]) => a === 'all' ? -1 : b === 'all' ? 1 : Number(b) - Number(a))
  return (
    <div className="analytics-head">
      <h3><Icon />{title}</h3>
      {options.length > 1 && <label className="chart-select">
        {choices[value]}<ChevronDown size={15} />
        <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
          {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>}
    </div>
  )
}

// Use the same point selection for pointer, touch and keyboard users. Keep text
// outside the SVG so the plot can stretch without distorting the type.
function Plot({ label, data, scale, bars = false, describe, children, tooltip, labels, onSelect }) {
  const [cursor, setCursor] = useState(null)
  const last = data.length - 1
  const limit = i => Math.max(0, Math.min(last, i))
  const index = limit(cursor ?? last)
  const x = i => bars ? (i + .5) / data.length : last ? i / last : .5
  const selected = data[index]
  function locate(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const fraction = (event.clientX - rect.left) / rect.width
    setCursor(limit(bars ? Math.floor(fraction * data.length) : Math.round(fraction * last)))
  }
  function navigate(event) {
    const positions = { Home: 0, End: last, ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, ArrowDown: index - 1 }
    if (event.key === 'Enter') onSelect?.(selected)
    if (event.key === 'Escape') setCursor(null)
    if (!Object.hasOwn(positions, event.key)) return
    event.preventDefault()
    setCursor(limit(positions[event.key]))
  }
  const active = cursor !== null
  const anchor = x(index)
  const gap = bars ? 'max(16px, ' + percent(.42 / data.length) + ')' : '16px'
  const tipLeft = 'calc(' + percent(anchor) + (anchor > .5 ? ' - 146px - ' : ' + ') + gap + ')'
  return (
    <ChartSurface className="analytics-plot" tabIndex={0} role="slider" aria-label={label}
      reveal={bars ? undefined : element => traceLine(element, data, scale)}
      aria-valuemin={1} aria-valuemax={data.length} aria-valuenow={index + 1}
      aria-valuetext={describe(selected, index)}
      onPointerMove={locate} onPointerDown={locate}
      onClick={event => { if (event.nativeEvent.pointerType === 'mouse') onSelect?.(selected) }}
      aria-keyshortcuts={onSelect ? 'Enter' : undefined}
      onPointerLeave={e => { if (e.pointerType !== 'touch') setCursor(null) }}
      onKeyDown={navigate} onFocus={() => setCursor(i => i ?? last)} onBlur={() => setCursor(null)}>
      {scale.ticks.map(tick => <div className={'axis-rule' + (tick === 0 ? ' baseline' : '')}
        style={{ top: percent(scale.y(tick)) }} key={tick}><span>{tick}</span></div>)}
      {labels.map(({ i, text }) => (
        <span key={i} className={'axis-label' + (!bars && i === last && last > 0 ? ' trend-end' : '')}
          style={{ left: percent(x(i)) }}>{text}</span>
      ))}
      {children(x, active ? index : null)}
      {active && <>
        {!bars && <span className="cursor-rule" style={{ left: percent(x(index)) }} />}
        <div className="plot-tip" aria-hidden="true"
          style={{ left: 'clamp(-10px, ' + tipLeft + ', 100% - 136px)' }}>
          {tooltip(selected, index)}
          {onSelect && <small>Open game →</small>}
        </div>
      </>}
    </ChartSurface>
  )
}

function TrendPlot({ series, onGame }) {
  const fill = useId()
  const values = series.flatMap(row => [row.net, row.expectedNet])
  const scale = axis(Math.min(0, ...values), Math.max(0, ...values))
  const end = series.length - 1
  const n = Math.min(6, series.length)
  const labels = Array.from({ length: n }, (_, k) => {
    const i = Math.round(k * end / Math.max(1, n - 1))
    return { i, text: dateLabel(series[i].game) }
  })
  const shaderData = useMemo(() => {
    const count = Math.min(192, series.length)
    const actual = new Float32Array(192)
    const expected = new Float32Array(192)
    const lastSample = Math.max(0, count - 1)
    for (let i = 0; i < count; i++) {
      const src = count === series.length ? i : Math.round(i * end / Math.max(1, lastSample))
      actual[i] = 1 - scale.y(series[src].net)
      expected[i] = 1 - scale.y(series[src].expectedNet)
    }
    return { actual, expected, last: lastSample, zero: 1 - scale.y(0) }
  }, [series, end, scale])
  return (
    <Plot label="Season performance by game. Press Enter for game details." onSelect={d => onGame(d.game)} scale={scale} data={series} labels={labels}
      describe={d => 'Game ' + d.played + ', ' + formatDate(d.game.date) + ', ' + d.game.opponent.name + ', ' + signed(d.net) + ' games vs .500, expected ' + signed(d.expectedNet.toFixed(1))}
      tooltip={d => <>
        <strong>{dateLabel(d.game)} {d.game.neutral || d.game.home ? 'vs' : '@'} {d.game.opponent.abbr || d.game.opponent.name}</strong>
        <span>Game {d.played} <b>{d.game.result} {d.game.ourScore}–{d.game.theirScore}</b></span>
        <span>Over .500 <b>{signed(d.net)}</b></span><span>Expected <b>{signed(d.expectedNet.toFixed(1))}</b></span>
      </>}>
      {(x, active) => {
        const path = field => series.map((d, i) => (i ? 'L' : 'M') + x(i) * 800 + ',' + scale.y(d[field]) * 200).join(' ')
        const line = path('net')
        const index = active ?? end
        return <>
          {end > 0 && <ShaderCanvas className="analytics-gl" fragment={performanceWave} uniforms={{
            uActual: shaderData.actual,
            uExpected: shaderData.expected,
            uLast: shaderData.last,
            uZero: shaderData.zero,
            uFocus: [x(index), 1 - scale.y(series[index].net)],
            uFocusExp: 1 - scale.y(series[index].expectedNet),
            uInspect: Number(active !== null),
            uPrimary: [0.12, 0.62, 1.0],
          }} />}
          <div className="trend-layer" aria-hidden="true">
            <svg className="trend-graph" viewBox="0 0 800 200" preserveAspectRatio="none" fill="none">
              <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--blue)" stopOpacity=".22" />
                <stop offset="100%" stopColor="var(--blue)" stopOpacity=".012" />
              </linearGradient></defs>
              {end > 0 && <path className="trend-fill" d={line + ' L800,200 L0,200 Z'} fill={'url(#' + fill + ')'} />}
              <path d={path('expectedNet')} stroke="#8b9bb5" strokeWidth="2.2" strokeDasharray="6 6" vectorEffect="non-scaling-stroke" />
              <path d={line} stroke="var(--blue)" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {series.length <= 20 && series.map((row, i) => (
              <i className="trend-point" key={row.game.id} style={{ left: percent(x(i)), top: percent(scale.y(row.net)) }} />
            ))}
          </div>
          {(active !== null || !end) && <i className="plot-dot expected" style={{ left: percent(x(index)), top: percent(scale.y(series[index].expectedNet)) }} />}
          <i className="plot-dot actual" style={{ left: percent(x(index)), top: percent(scale.y(series[index].net)) }} />
        </>
      }}
    </Plot>
  )
}

export function PerformanceChart({ series, onGame }) {
  const [range, setRange] = useState('all')
  const choices = { all: 'Full season' }
  if (series.length > 30) choices[30] = 'Last 30'
  if (series.length > 10) choices[10] = 'Last 10'
  if (series.length > 5 && series.length <= 30) choices[5] = 'Last 5'
  return (
    <section className="analytics-card chart-card">
      <ChartHead icon={ChartSpline} title="Season performance" label="Performance range" value={range} choices={choices} onChange={setRange} />
      <div className="plot-key">
        <span><i className="key-line" />Games over .500</span>
        <span><i className="key-dash" />Expected</span>
      </div>
      <TrendPlot key={range} onGame={onGame} series={range === 'all' ? series : series.slice(-Number(range))} />
    </section>
  )
}

export function ScoringChart({ games, unit }) {
  const [grouping, setGrouping] = useState('month')
  const groups = scoringGroups(games, grouping)
  const scale = axis(0, Math.max(1, ...groups.flatMap(item => [item.scored, item.allowed])))
  const labels = groups.map(({ label }, i) => ({ i, text: label }))
  const scoredArr = useMemo(() => {
    const arr = new Float32Array(32)
    groups.slice(0, 32).forEach((d, i) => { arr[i] = 1 - scale.y(d.scored) })
    return arr
  }, [groups, scale])
  const allowedArr = useMemo(() => {
    const arr = new Float32Array(32)
    groups.slice(0, 32).forEach((d, i) => { arr[i] = 1 - scale.y(d.allowed) })
    return arr
  }, [groups, scale])
  return (
    <section className="analytics-card chart-card">
      <ChartHead icon={ChartColumn} title={unit + 's per game'} label="Scoring breakdown"
        value={grouping} choices={{ month: 'By month', venue: 'By venue', recent: 'Last 10' }} onChange={setGrouping} />
      <div className="plot-key">
        <span><i className="key-square" />Scored</span><span><i className="key-square against" />Allowed</span>
      </div>
      {groups.length ? <Plot key={grouping} label={unit + 's per game'} bars scale={scale} data={groups} labels={labels}
        describe={(d, i) => [i + 1, d.label, d.played + ' games', d.scored.toFixed(2) + ' scored', d.allowed.toFixed(2) + ' allowed'].join(', ')}
        tooltip={d => <>
          <strong>{d.label} · {d.played} {d.played === 1 ? 'game' : 'games'}</strong>
          <span>Scored <b>{d.scored.toFixed(2)}</b></span><span>Allowed <b>{d.allowed.toFixed(2)}</b></span>
        </>}>
        {(x, active) => {
          const focusIndex = active ?? Math.max(0, groups.length - 1)
          const focusY = Math.max(scoredArr[focusIndex] ?? 0, allowedArr[focusIndex] ?? 0)
          return <>
            {groups.length <= 32 && <ShaderCanvas className="analytics-gl bars-gl" fragment={scoringBars} uniforms={{
              uScored: scoredArr,
              uAllowed: allowedArr,
              uCount: groups.length,
              uFocusIndex: focusIndex,
              uInspect: Number(active !== null),
              uFocus: [x(focusIndex), focusY],
              uPrimary: [0.12, 0.62, 1.0],
            }} />}
            <div className="bar-groups">
              {groups.map((d, i) => (
                <div className="bar-pair" key={i} style={{ '--bar-delay': i * 40 + 'ms' }} data-muted={active !== null && active !== i}>
                  <span style={{ height: percent(1 - scale.y(d.scored)) }} />
                  <span style={{ height: percent(1 - scale.y(d.allowed)) }} />
                </div>
              ))}
            </div>
          </>
        }}
      </Plot> : <p>Game dates unavailable. Select “By venue” to compare scores.</p>}
    </section>
  )
}
