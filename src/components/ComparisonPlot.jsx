import { useId } from 'react'
import { ChartSurface } from './AnalyticsCharts.jsx'
import './comparison-plot.css'

// Shared game axis. Missing ratios (e.g. no fourth-down attempts) leave a
// break in the path rather than implying a failed conversion.
export function ComparisonPlot({ rows, labels, at, onChange, format, children, sliderClass = '' }) {
  const id = useId()
  const last = rows.length - 1
  const values = rows.flat().filter(Number.isFinite)
  const low = Math.min(...values, values[0] ?? 0)
  const high = Math.max(...values, values[0] ?? 1)
  const scale = 10 ** Math.floor(Math.log10((high - low || 1) / 4))
  const tick = [1, 2, 2.5, 5, 10].find(x => x * scale >= (high - low) / 4) * scale
  const step = values.every(Number.isInteger) ? Math.max(1, Math.ceil(tick)) : tick
  const min = Math.floor(low / step) * step
  const intervals = Math.max(1, Math.ceil((high - min) / step))
  const x = i => last ? i / last : .5
  const y = n => 1 - (n - min) / (step * intervals)
  const path = side => rows.map((pair, i) => !Number.isFinite(pair[side]) ? '' :
    (Number.isFinite(rows[i - 1]?.[side]) ? 'L' : 'M') + x(i) * 1000 + ',' + y(pair[side]) * 200).join(' ')
  const locate = event => {
    if (event.type === 'pointermove' && event.pointerType === 'touch') return
    const bounds = event.currentTarget.getBoundingClientRect()
    onChange(Math.min(last, Math.max(0, Math.round((event.clientX - bounds.left) / bounds.width * last))))
  }
  const tickCount = Math.min(rows.length, 6)
  return <div className="compare-figure">
    <div className="compare-legend">
      {labels.map((label, side) => <span key={side}><i />{label} <b>{format(rows[at][side])}</b></span>)}
    </div>
    <ChartSurface className="compare-graph" aria-hidden="true" onPointerDown={locate} onPointerMove={locate}>
      {Array.from({ length: intervals + 1 }, (_, i) => {
        const value = min + i * step
        return <div className={'axis-rule' + (Math.abs(value) < .001 ? ' baseline' : '')}
          key={i} style={{ top: 100 * y(value) + '%' }}><span>{Number(value.toFixed(2))}</span></div>
      })}
      <div className="compare-strokes">
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" fill="none">
          {[0, 1].map(side => <path key={side} d={path(side)} stroke={side ? 'var(--other)' : 'var(--club)'}
            strokeWidth="3" vectorEffect="non-scaling-stroke" strokeDasharray={side ? '7 6' : undefined} strokeLinejoin="round" />)}
        </svg>
        {rows.map((pair, i) => pair.map((value, side) => Number.isFinite(value) &&
          (i === at || rows.length <= 20) && <i key={side} data-selected={at === i} data-side={side}
            style={{ left: 100 * x(i) + '%', top: 100 * y(value) + '%' }} />))}
      </div>
      <div className="compare-crosshair" style={{ left: x(at) * 100 + '%' }} />
      {Array.from({ length: tickCount }, (_, k) => {
        const i = Math.round(k * last / Math.max(1, tickCount - 1))
        return <span className="axis-label" key={i} style={{ left: x(i) * 100 + '%' }}>G{i + 1}</span>
      })}
    </ChartSurface>
    <div className={'compare-scrub ' + sliderClass}>
      <label htmlFor={id}>{children}</label>
      <input id={id} type="range" min="1" max={rows.length} value={at + 1} disabled={!last}
        aria-valuetext={'Game ' + (at + 1) + ', ' + labels.map((name, side) => name + ' ' + format(rows[at][side])).join(', ')}
        onChange={e => onChange(Number(e.target.value) - 1)} />
    </div>
  </div>
}
