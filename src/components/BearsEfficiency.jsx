import { useMemo, useState } from 'react'
import { ChevronDown, Gauge } from 'lucide-react'
import { useBearsEfficiency } from '../useBearsEfficiency.js'
import { formatDate } from '../format.js'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { QuarterMatrix } from './QuarterMatrix.jsx'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import efficiencyField from './efficiencyField.frag?raw'
import '../bears-efficiency.css'

const stats = [
  ['yardsPerPlay', 'Yards per play'],
  ['thirdDown', 'Third down'],
  ['fourthDown', 'Fourth down'],
  ['redZone', 'Red zone TDs'],
  ['giveaways', 'Turnovers'],
]

function measure(stat) {
  if (typeof stat === 'number') return { value: stat, text: String(stat) }
  if (!stat.attempts) return { value: 0, text: '—', detail: 'No attempts' }
  const value = stat.made / stat.attempts
  return { value, text: (100 * value).toFixed(1) + '%', detail: stat.made + '/' + stat.attempts }
}

function Comparison({ bears, opponents }) {
  const [focusRow, setFocusRow] = useState(null)
  const rows = useMemo(() => stats.map(([key, label]) => {
    const left = measure(bears[key])
    const right = measure(opponents[key])
    // Rates use a fixed 100% scale. Scale yardage and counts to the larger
    // of the two values so the bar lengths remain comparable.
    const max = typeof bears[key] === 'number' ? Math.max(left.value, right.value, 1) : 1
    const display = item => key === 'yardsPerPlay' ? item.value.toFixed(2) : item.text
    return {
      key,
      label,
      left,
      right,
      leftRatio: Math.max(0, Math.min(1, left.value / max)),
      rightRatio: Math.max(0, Math.min(1, right.value / max)),
      leftText: display(left),
      rightText: display(right),
    }
  }), [bears, opponents])

  const ratios = useMemo(() => {
    const left = new Float32Array(5)
    const right = new Float32Array(5)
    rows.forEach((row, index) => {
      left[index] = row.leftRatio
      right[index] = row.rightRatio
    })
    return { left, right }
  }, [rows])

  const uniforms = useMemo(() => ({
    uLeft: ratios.left,
    uRight: ratios.right,
    uFocus: [focusRow ?? -1, focusRow !== null ? 1 : 0],
  }), [ratios, focusRow])

  return <div className="bears-comparison" onPointerLeave={() => setFocusRow(null)}>
    <ShaderCanvas className="efficiency-gl" fragment={efficiencyField} uniforms={uniforms} />
    {rows.map((row, index) => (
      <div
        className="bears-comparison-row"
        key={row.key}
        tabIndex={0}
        data-active={focusRow === index}
        style={{ '--delay': index * 60 + 'ms' }}
        onPointerEnter={() => setFocusRow(index)}
        onFocus={() => setFocusRow(index)}
        onBlur={() => setFocusRow(prev => prev === index ? null : prev)}
      >
        <span>{row.leftText}<small>{row.left.detail}</small></span>
        <i><i style={{ width: 100 * row.leftRatio + '%' }} /></i>
        <b>{row.label}</b>
        <i><i style={{ width: 100 * row.rightRatio + '%' }} /></i>
        <span>{row.rightText}<small>{row.right.detail}</small></span>
      </div>
    ))}
  </div>
}

function QuarterScoring({ bears, opponents }) {
  return <div className="bears-quarters">
    <h4>Points by quarter</h4>
    <div className="bears-periods">
      {bears.map((points, index) => {
        const other = opponents[index]
        const sum = points + other
        const diff = points - other
        return <div key={index} style={{ '--delay': index * 70 + 'ms' }}>
          <span>{index === 4 ? 'OT' : 'Q' + (index + 1)}</span>
          <div className="bears-dial">
            <svg viewBox="0 0 64 64" fill="none" strokeWidth="5" aria-hidden="true">
              <circle cx="32" cy="32" r="28" stroke={sum ? 'var(--opponent)' : '#354a64'} />
              {sum > 0 && <circle cx="32" cy="32" r="28" pathLength="100" transform="rotate(-90 32 32)"
                stroke="var(--chicago)" strokeDasharray={100 * points / sum + ' 100'} />}
            </svg>
            <b>{diff > 0 && '+'}{diff}</b>
          </div>
          <strong><span>{points}</span>–{other}</strong>
        </div>
      })}
    </div>
    <p>Each ring shows the scoring split and Chicago’s point margin.</p>
  </div>
}

export function BearsEfficiency({ games }) {
  const [sample, setSample] = useState({ id: '' })
  const season = useBearsEfficiency(games)
  if (!season) return null
  const selected = season.games.find(row => String(row.game.id) === sample.id)
  const { bears, opponents } = selected ?? season
  const single = selected?.game
  return <section className="analytics-card chart-card bears-efficiency" aria-label="Bears efficiency comparison">
    <div className="analytics-head">
      <h3><Gauge />Team efficiency</h3>
      <label className="chart-select">
        {single ? (single.week ? 'Wk ' + single.week : formatDate(single.date)) + ' · ' + single.opponent.abbr : 'Season totals'}<ChevronDown size={15} />
        <select aria-label="Efficiency sample" value={single?.id ?? ''} onChange={event => setSample({ id: event.target.value })}>
          <option value="">Season totals</option>
          {season.games.map(({ game }) => <option value={game.id} key={game.id}>
            {game.week ? 'Week ' + game.week : formatDate(game.date)} · {game.home || game.neutral ? 'vs' : '@'} {game.opponent.name}
          </option>)}
        </select>
      </label>
    </div>
    <div className="plot-key bears-efficiency-key">
      <span><i className="key-square" />Bears</span>
      <span><i className="key-square" />{single?.opponent.name ?? 'Opponents'}</span>
      <span>{single ? formatDate(single.date, { withYear: true }) : season.played + ' of ' + games.length + ' games'} · ESPN box scores</span>
    </div>
    <ChartSurface className="bears-matchup" key={single?.id ?? 'season'}>
      <Comparison bears={bears} opponents={opponents} />
      <QuarterScoring bears={bears.quarters} opponents={opponents.quarters} />
    </ChartSurface>
    <QuarterMatrix rows={season.games} sample={sample} onSelect={setSample} />
  </section>
}
