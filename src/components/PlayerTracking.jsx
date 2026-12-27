import { useMemo, useState } from 'react'
import { RadioTower } from 'lucide-react'
import { getBearsAnalytics } from '../api.js'
import { maxTrackingWeek, mergeTrackingSeason } from '../bearsAnalytics.js'
import tracking from '../bearsTracking.json'
import { useAsync } from '../useAsync.js'
import { ChartSurface } from './AnalyticsCharts.jsx'

const labels = {
  Passing: {
    title: 'Completion rate', unit: '%', delta: 'pp',
    extra: [['Time to throw', 's'], ['Intended air yards', 'yd'], ['Tight windows', '%']],
  },
  Rushing: {
    title: 'Rushing yards', unit: ' yd', delta: 'yd',
    extra: [['Time to scrimmage', 's'], ['Over expected per carry', 'yd'], ['8+ in the box', '%']],
  },
  Receiving: {
    title: 'Yards after catch per reception', unit: ' yd', delta: 'yd',
    extra: [['Separation', 'yd'], ['Cushion', 'yd'], ['Target depth', 'yd']],
  },
}

const pretty = (n, unit) => +n.toFixed(1) + unit

export function PlayerTracking({ group, player, season, through }) {
  const [week, setWeek] = useState(null)
  const baseSeason = tracking.seasons[season] ?? null
  const latestWeek = Math.max(Number(through) || 0, ...(player.log ?? []).map(g => Number(g.week) || 0))
  const needsLive = season >= 2025 && latestWeek > maxTrackingWeek(baseSeason)
  const live = useAsync(({ fresh }) => needsLive ? getBearsAnalytics('tracking', season, { fresh }) : Promise.resolve(null), [season, needsLive])
  const seasonData = useMemo(() => mergeTrackingSeason(baseSeason, live.data?.tracking), [baseSeason, live.data])
  const tracked = seasonData?.[group]?.[player.id]
  if (!tracked) return null
  const points = player.log.filter(g => tracked[g.week]).map(g => ({ ...g, line: tracked[g.week] }))
  if (!points.length) return null
  const { title, unit, delta, extra } = labels[group]
  const selected = points.find(g => g.week === week) ?? points.at(-1)
  const [actual, expected, ...metrics] = selected.line
  const diff = actual - expected
  const values = points.flatMap(g => g.line.slice(0, 2))
  const max = group === 'Passing' ? 100 : Math.max(...values, 1)
  const min = Math.min(0, ...values)
  const height = n => Math.abs(n) / (max - min) * 100 + '%'
  return <section className="pi-tracking" aria-label={player.name + ' Next Gen Stats'}>
    <div className="pi-track-main">
      <h3><RadioTower size={20} />{title}</h3>
      <div className="pi-track-key">
        <span>Actual <strong>{pretty(actual, unit)}</strong></span>
        <span>Expected <strong>{pretty(expected, unit)}</strong></span>
      </div>
      <ChartSurface className="pi-track-plot">
        <span style={{ bottom: height(min) }} />
        {points.map(({ week, title, line }, i) => <button key={week} aria-pressed={selected.week === week}
          aria-label={title + ' · Actual ' + pretty(line[0], unit) + ' · Expected ' + pretty(line[1], unit)}
          onClick={() => setWeek(week)} onMouseEnter={() => setWeek(week)} onFocus={() => setWeek(week)}>
          {line.slice(0, 2).map((value, j) => <i key={j} style={{
            height: height(value), bottom: height(Math.min(0, value) - min),
            '--delay': (i * 38 + j * 55) + 'ms', transformOrigin: value < 0 ? 'top' : 'bottom',
          }} />)}
          <span>W{week}</span>
        </button>)}
      </ChartSurface>
    </div>
    <div className="pi-track-details">
      <a href={'https://nextgenstats.nfl.com/stats/' + group.toLowerCase() + '/' + season + '/REG/' + selected.week}
        target="_blank" rel="noreferrer">NFL Next Gen Stats ↗</a>
      <div><b>{selected.title}</b><strong data-pos={diff >= 0}>{diff > 0 && '+'}{diff.toFixed(1)} {delta}</strong></div>
      {extra.map(([label, unit], i) => <div key={label}><span>{label}</span><b>{metrics[i] == null ? '—' : metrics[i].toFixed(unit === '%' ? 1 : 2) + (unit === '%' ? '' : ' ') + unit}</b></div>)}
      <small>{player.name} · {points.length} of {player.log.length} games with weekly tracking data</small>
    </div>
  </section>
}
