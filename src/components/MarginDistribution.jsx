import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { marginCurves } from '../margins.js'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import fragment from './margin.frag?raw'
import './margin-distribution.css'

const signed = n => n > 0 ? '+' + n : String(n).replace('-', '−')

export function MarginDistribution({ results, unit }) {
  const [first, second] = results.map(result => result.stats.games)
  const { curves, min, max, steps } = useMemo(() => marginCurves([first, second]), [first, second])
  const [selection, setSelection] = useState(1)
  const margin = Math.max(min, Math.min(max, selection))
  const x = (margin - min) / (max - min)
  const zero = -min / (max - min)
  const threshold = margin > 0 ? 'Won by ' + margin + '+ ' + unit + 's'
    : margin === 0 ? 'Won or tied' : 'Margin ≥ ' + signed(margin) + ' ' + unit + (margin === -1 ? '' : 's')
  const sides = curves.map(({ n, count, median, deviation }, i) => {
    const found = count(margin)
    const share = found / n
    const percent = (100 * share).toFixed(1).replace(/\.0$/, '') + '%'
    return { club: results[i].club, found, n, median, deviation, share, percent }
  })
  const orangeFirst = results[0].club.league === 'nfl'
  const colors = orangeFirst ? ['#ffab68', '#51deff'] : ['#51deff', '#ffab68']
  function inspect(event) {
    if (event.pointerType !== 'mouse' || event.buttons) return
    const bounds = event.currentTarget.getBoundingClientRect()
    setSelection(min + Math.round((event.clientX - bounds.left) / bounds.width * (max - min)))
  }

  return <section className="margin-chart" aria-label="Final margin distribution">
    <div className="margin-toolbar">
      <h4>Final margins</h4>
      <div className="margin-control">
        <button aria-label="Decrease margin" disabled={margin === min} onClick={() => setSelection(margin - 1)}><ChevronLeft size={17} /></button>
        <strong>{threshold}</strong>
        <button aria-label="Increase margin" disabled={margin === max} onClick={() => setSelection(margin + 1)}><ChevronRight size={17} /></button>
      </div>
    </div>
    <div className="margin-readings">
      {sides.map(({ club, percent, found, n, median, deviation }, i) =>
        <div key={club.key} style={{ '--line': colors[i] }}>
          <b>{club.abbr}</b>
          <strong>{percent}</strong>
          <span>{found} of {n} {n === 1 ? 'game' : 'games'}</span>
          <small>Median {signed(median)} · SD {deviation.toFixed(1)}</small>
        </div>)}
    </div>
    <div className="margin-field">
      <ShaderCanvas fragment={fragment} uniforms={{
        uA: curves[0].heights, uB: curves[1].heights, uSteps: steps, uOrange: Number(orangeFirst),
        uFocus: [x, sides[0].share], uSecond: sides[1].share,
      }} />
      {[0, 25, 50, 75, 100].map(y =>
        <div className="margin-rule" key={y} style={{ bottom: y + '%' }} aria-hidden="true">
          {y % 50 === 0 && <span>{y}%</span>}
        </div>)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {curves.map(({ path }, i) => <g key={i}>
          <polygon fill={colors[i]} fillOpacity=".09" points={'0,100 ' + path + ' 100,100'} />
          <polyline points={path} fill="none" stroke={colors[i]} vectorEffect="non-scaling-stroke"
            strokeWidth="2.5" strokeLinejoin="round" strokeDasharray={i ? '7 4' : undefined} />
        </g>)}
      </svg>
      <div className="margin-zero" style={{ left: zero * 100 + '%' }} />
      <div className="margin-focus" style={{ left: x * 100 + '%' }}>
        {sides.map(({ share }, i) => <i key={i} style={{ bottom: share * 100 + '%', borderColor: colors[i] }} />)}
      </div>
      <div className="margin-axis" aria-hidden="true">
        <span>{signed(min)}</span>
        {zero > .13 && zero < .87 && <span style={{ left: zero * 100 + '%' }}>0</span>}
        <span>{signed(max)}</span>
      </div>
      <input type="range" min={min} max={max} value={margin} aria-label="Minimum final margin"
        aria-valuetext={threshold + '. ' + sides.map(side => side.club.name + ' ' + side.percent).join(', ')}
        onChange={event => setSelection(event.target.valueAsNumber)} onPointerMove={inspect} />
    </div>
    <div className="margin-note">Slide across the chart to see the share of games at or above each margin. SD is the standard deviation of final margins.</div>
  </section>
}
