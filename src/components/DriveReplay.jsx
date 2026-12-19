import { useEffect, useState } from 'react'
import { ArrowRight, ChartSpline, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { bestDrive } from '../impact.js'
import { ShaderCanvas } from './ShaderCanvas.jsx'
import fragment from './drive.frag?raw'
import '../drive.css'

const labels = { 'Opp touchdown': 'Defensive TD', 'End of half': 'Clock expired' }
const signed = n => (n > 0 ? '+' : '') + n
const epa = n => signed(n.toFixed(2))
const clock = p => (p.quarter === 5 ? 'OT' : 'Q' + p.quarter) + ' ' + p.clock
const yards = Array.from({ length: 9 }, (_, i) => (i + 1) * 10)
const outcome = d => labels[d.result] ?? d.result
const tone = p => p.yards < 0 ? -1 : p.type === 'P' ? 1 : 0

function DriveField({ snaps, index, offense, defense, onStep }) {
  const current = snaps[index]
  const origin = 100 - current.toGoal
  const uniforms = {
    uStart: origin / 100,
    uFocus: [(origin + current.yards) / 100, 1 - (index + .5) / snaps.length],
    uTone: tone(current), uRows: snaps.length,
  }
  function keyStep(event) {
    const keys = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1, ArrowLeft: index - 1, Home: 0, End: snaps.length - 1 }
    if (!Object.hasOwn(keys, event.key)) return
    event.preventDefault()
    onStep(Math.max(0, Math.min(snaps.length - 1, keys[event.key])))
  }
  return <div className="drive-stadium">
    <div className="drive-legend">
      <span>{offense} <ArrowRight size={15} /></span>
      <span>Dropback</span><span>Rush</span><span>Loss</span>
    </div>
    <div className="drive-pitch">
      <b>{offense}</b>
      <div className="drive-turf">
        {yards.map(n => <span className="drive-stripe" key={n} style={{ left: n + '%' }} aria-hidden="true">
          <i>{Math.min(n, 100 - n)}</i><i>{Math.min(n, 100 - n)}</i>
        </span>)}
        <div className="drive-rows" style={{ '--snaps': snaps.length }} role="slider" tabIndex={0}
          aria-orientation="vertical" aria-label="Drive snap" aria-valuemin={1} aria-valuemax={snaps.length}
          aria-valuenow={index + 1} aria-valuetext={[clock(current), current.description, current.yards + ' yards', epa(current.epa) + ' EPA'].join(', ')}
          onKeyDown={keyStep} onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect()
            const row = Math.floor((event.clientY - rect.top) / rect.height * snaps.length)
            onStep(Math.max(0, Math.min(snaps.length - 1, row)))
          }}>
          <ShaderCanvas fragment={fragment} uniforms={uniforms} />
          {snaps.map((p, i) => {
            const start = 100 - p.toGoal
            const end = start + p.yards
            return <div key={p.index} className="drive-lane" data-active={i === index} data-tone={tone(p)}
              title={clock(p) + ' · ' + p.description + ' · ' + signed(p.yards) + ' yd'}>
              <span style={{ left: Math.min(start, end) + '%', width: Math.abs(p.yards) + '%' }} />
              <i style={{ left: start + '%' }} />
              <b style={{ left: end + '%' }} />
              <em style={Math.max(start, end) <= 82 ? { left: 'calc(' + Math.max(start, end) + '% + 9px)' }
                : { right: 'calc(' + (100 - Math.min(start, end)) + '% + 9px)' }}>{signed(p.yards)}</em>
            </div>
          })}
        </div>
      </div>
      <b>{defense}</b>
    </div>
    <small>Read top to bottom. Select a row to inspect a snap.</small>
  </div>
}

export function DriveReplay({ drives, rival, selected, onSelect, onProbability }) {
  const [playing, setPlaying] = useState(false)
  const drive = drives.find(d => d.id === selected.drive)
  const choices = drives.filter(d => d.bears === drive.bears)
  const snaps = drive.snaps
  const index = snaps.indexOf(selected)
  const last = snaps.length - 1
  const [offense, defense] = drive.bears ? ['CHI', rival] : [rival, 'CHI']

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (index + 1 >= last) setPlaying(false)
      if (index < last) onSelect(snaps[index + 1].index)
    }, 1650)
    return () => clearTimeout(timer)
  }, [playing, snaps, index, last, onSelect])

  function step(i) {
    setPlaying(false)
    onSelect(snaps[i].index)
  }
  function jump(d) {
    setPlaying(false)
    onSelect(d.snaps.at(-1).index)
  }
  function toggle() {
    if (!playing && index === last) onSelect(snaps[0].index)
    setPlaying(!playing)
  }
  const down = ['', '1st', '2nd', '3rd', '4th'][selected.down]
  const spot = selected.toGoal === 50 ? 'Midfield' : selected.toGoal > 50 ? offense + ' ' + (100 - selected.toGoal) : defense + ' ' + selected.toGoal
  return <div className="drive-replay">
    <div className="drive-tools">
      <div role="group" aria-label="Possession">
        {['CHI', rival].map((team, i) => {
          const best = bestDrive(drives.filter(d => d.bears === (i === 0)))
          return <button key={team} disabled={!best} aria-pressed={team === offense}
            onClick={() => team !== offense && jump(best)}>{team}</button>
        })}
      </div>
      <select aria-label="Offensive drive" value={drive.id} onChange={e => jump(choices.find(d => d.id === Number(e.target.value)))}>
        {choices.map(d => <option key={d.id} value={d.id}>#{d.id} · {clock(d.snaps[0])} · {outcome(d)}</option>)}
      </select>
      <button className="drive-top" onClick={() => jump(bestDrive(choices))}>Highest EPA</button>
    </div>
    <div className="drive-summary">
      <div><small>Drive result</small><strong>{outcome(drive)}</strong></div>
      <div><small>Snap yards</small><strong>{signed(drive.yards)} yd</strong></div>
      <div><small>Total EPA</small><strong>{epa(drive.epa)}</strong></div>
      <div><small>Positive EPA</small><strong>{drive.successes} of {snaps.length}</strong></div>
    </div>
    <div className="drive-board">
      <DriveField snaps={snaps} index={index} offense={offense} defense={defense} onStep={step} />
      <div className="impact-detail">
        <div className="impact-head"><b>{clock(selected)}</b><span>Snap {index + 1} / {snaps.length}</span></div>
        <div className="impact-readout"><strong>{signed(selected.yards)} yd</strong><b data-loss={selected.epa < 0}>{epa(selected.epa)} EPA</b></div>
        <div className="impact-description">
          <small>{spot} · {down} & {selected.distance} · {selected.type === 'P' ? 'Dropback' : 'Rush'}</small>
          {selected.description.replace(/([A-Z])\.(?=[A-Z])/g, '$1. ')}
        </div>
        <div className="impact-controls">
          <button aria-label="Previous snap" disabled={index === 0} onClick={() => step(index - 1)}><ChevronLeft size={16} /></button>
          <button disabled={last === 0} onClick={toggle}>{playing ? <><Pause size={14} />Pause</> : index === last ? <><RotateCcw size={14} />Replay</> : <><Play size={14} />Play</>}</button>
          <button aria-label="Next snap" disabled={index === last} onClick={() => step(index + 1)}><ChevronRight size={16} /></button>
        </div>
        <button className="drive-link" onClick={onProbability}><ChartSpline size={15} />Win probability · {(selected.after * 100).toFixed(1)}%</button>
      </div>
    </div>
    <details>
      <summary>How to read the drive</summary>
      <p>Each row starts at the line of scrimmage and ends at the recorded gain or loss. The rows show play order. The numbers show yards gained or lost. Gaps between rows can reflect penalties or skipped plays.</p>
      <p>Totals sum the displayed runs and dropbacks, including sacks and scrambles. They exclude kicks, penalties on nullified plays, spikes, kneels and two-point attempts. Drive numbers and results come from nflverse. Drives without qualifying snaps are omitted.</p>
    </details>
  </div>
}
