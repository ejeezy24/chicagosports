import { useState } from 'react'
import { ChartNoAxesColumn, ChevronDown } from 'lucide-react'
import { DEFENSE, OFFENSE } from '../coachGame.js'
import '../coach-stats.css'

const downs = ['All downs', '1st down', '2nd down', '3rd down', '4th down']
const scrimmage = new Set(OFFENSE.map(call => call.id))

function CallMix({ team, plays }) {
  const runs = plays.filter(play => play.offense === 'inside' || play.offense === 'outside').length
  const passes = plays.length - runs
  const share = plays.length ? 100 * runs / plays.length : 0
  return <div>
    <h4>{team} offense</h4>
    {plays.length ? <>
      <div className="sim-mix" aria-hidden="true">
        <i style={{ width: share + '%' }} />
      </div>
      <div className="sim-flex sim-mix-key">
        <span>Run ({runs}) <b>{Math.round(share)}%</b></span>
        <span>Pass ({passes}) <b>{100 - Math.round(share)}%</b></span>
      </div>
    </> : <p>No offensive calls yet.</p>}
  </div>
}

function DefensiveCalls({ opponent, plays }) {
  const counts = DEFENSE.map(({ id, name }) => ({
    id, name, count: plays.filter(play => play.defense === id).length,
  })).filter(row => row.count).sort((a, b) => b.count - a.count)
  const total = counts.reduce((n, row) => n + row.count, 0)
  return <div>
    <h4>{opponent} defense vs. CHI</h4>
    {counts.length === 0 && <p>No defensive calls yet.</p>}
    <div className="sim-coverage">
      {counts.slice(0, 2).map(({ id, name, count }) => {
        const share = 100 * count / total
        return <div key={id}>
          <span>{name} ({count})</span>
          <div aria-hidden="true"><i style={{ width: share + '%' }} /></div>
          <b>{Math.round(share)}%</b>
        </div>
      })}
    </div>
  </div>
}

export function CoachStats({ game }) {
  const [down, setDown] = useState(0)
  // Track the call, even when the pass ends in a sack or an interception.
  const calls = game.log.filter(play => scrimmage.has(play.offense))
  if (!calls.length) return null
  const plays = down ? calls.filter(play => play.down === down) : calls
  const chicago = plays.filter(play => play.possession === 'CHI')
  return <section className="analytics-card sim-stats" aria-label="Play calls">
    <div className="sim-flex">
      <h3><ChartNoAxesColumn />Play calls</h3>
      <label className="chart-select">
        {downs[down]}<ChevronDown size={15} />
        <select aria-label="Filter play calls by down" value={down} onChange={e => setDown(Number(e.target.value))}>
          {downs.map((label, index) => <option key={label} value={index}>{label}</option>)}
        </select>
      </label>
    </div>
    {plays.length ? <div className="sim-stats-grid">
      <CallMix team="CHI" plays={chicago} />
      <DefensiveCalls opponent={game.opponent} plays={chicago} />
      <CallMix team={game.opponent} plays={plays.filter(play => play.possession === game.opponent)} />
    </div> : <p>No run or pass calls on {downs[down]} yet.</p>}
  </section>
}
