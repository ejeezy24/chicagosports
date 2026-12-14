import { useEffect, useMemo, useState } from 'react'
import { Plus, Share2, UsersRound } from 'lucide-react'
import { ARCHIVE } from '../archiveData.js'
import { Panel } from './ui.jsx'
import { accentFor } from '../teams.js'
import { curatedPlayers, clearLineup, lineupEntries, lineupFromHash, lineupHash, placePlayer, readSavedLineup, removePlayer, slotsFor, writeSavedLineup } from '../lineup.js'
import { copyText } from '../share.js'
import '../lineup.css'

const FORMATION = {
  baseball: { CF: [50, 11], LF: [15, 23], RF: [85, 23], SS: [34, 38], '2B': [66, 38], '3B': [17, 61], '1B': [83, 61], P: [50, 61], C: [50, 87], DH: [85, 87] },
  football: { S: [50, 11], LB: [36, 29], CB: [84, 20], DL: [63, 37], WR: [15, 55], OL: [47, 55], TE: [82, 55], QB: [47, 72], RB: [29, 89], K: [83, 86] },
  basketball: { PG: [50, 80], SG: [14, 58], SF: [85, 43], PF: [32, 26], C: [57, 19] },
  hockey: { LW: [16, 20], RW: [84, 20], C: [50, 33], LD: [25, 60], RD: [75, 60], G: [50, 84] },
}

function FieldLines({ sport }) {
  return <svg viewBox="0 0 600 340" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    {sport === 'football' ? <>
      <path d="M0 26H600M0 314H600" strokeWidth="4" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M0 ${55 + i * 28.75}h600`} />)}
      <path d="M220 30v280M380 30v280" strokeDasharray="1 6" strokeWidth="16" />
    </> : sport === 'baseball' ? <>
      <path d="M300 301 26 105Q300 -78 574 105Z" fill="#48ac75" fillOpacity=".24" />
      <path d="M300 301 120 172Q300 34 480 172Z" fill="#d98c59" fillOpacity=".66" stroke="none" />
      <path d="M300 301 170 208 300 115 430 208Z" fill="#22765a" />
      <path d="M22 102 300 301 578 102" strokeWidth="4" />
      <path d="M290 115l10 -7 10 7 -10 7Z" fill="currentColor" />
      <ellipse cx="300" cy="208" rx="24" ry="17" fill="#ce8c62" />
    </> : sport === 'basketball' ? <>
      <path d="M213 0v135h174V0M45 0V80Q300 430 555 80V0M270 25H330M300 25v10" />
      <circle cx="300" cy="44" r="10" /><circle cx="300" cy="135" r="53" />
      <circle cx="300" cy="340" r="56" />
    </> : <>
      <path d="M0 170H600M0 98H600M0 242H600M0 305H600M0 35H600" />
      <circle cx="300" cy="170" r="54" />
      {[92,508].map(x => <g key={x}><circle cx={x} cy="64" r="42" /><circle cx={x} cy="275" r="42" /></g>)}
    </>}
  </svg>
}

export function LineupBuilder({ team }) {
  const [lineup, setLineup] = useState(() => lineupFromHash(window.location.hash, team) ?? readSavedLineup(team))
  const [customName, setCustomName] = useState('')
  const [customEra, setCustomEra] = useState('')
  const [selectedPlayer, setSelectedPlayer] = useState('')
  const [selectedSlot, setSelectedSlot] = useState('')
  const [dragged, setDragged] = useState(null)
  const [storageError, setStorageError] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  const players = useMemo(() => curatedPlayers(team), [team])
  const slots = useMemo(() => slotsFor(team), [team])
  const occupied = new Set(lineupEntries(lineup).map((entry) => entry.id))
  const available = players.filter((entry) => !occupied.has(entry.id))
  const place = (slot, entry) => {
    setLineup((current) => placePlayer(current, slot, entry, team))
    setSelectedPlayer('')
    setSelectedSlot('')
    setCopyStatus('')
  }
  useEffect(() => { setStorageError(!writeSavedLineup(team, lineup)) }, [team, lineup])
  const addCustom = () => {
    const name = customName.trim()
    if (!name || !selectedSlot) return
    place(selectedSlot, { id: `custom:${name.toLocaleLowerCase()}:${customEra.trim().toLocaleLowerCase()}`, name, era: customEra, sourceType: 'custom' })
    setCustomName(''); setCustomEra('')
  }
  const addSelected = () => {
    const entry = players.find((candidate) => candidate.id === selectedPlayer)
    if (entry && selectedSlot) place(selectedSlot, entry)
  }
  const copyShare = async () => {
    const hash = lineupHash(lineup, team)
    if (!hash) return setCopyStatus('Lineup is too large to share.')
    const url = `${window.location.origin}${window.location.pathname}?team=${team.key}&tab=lineup${hash}`
    const result = await copyText(url)
    setCopyStatus(result === 'copied' ? 'Share link copied.' : result === 'manual' ? 'Share link ready to copy.' : 'Could not copy the link. Please try again.')
  }
  const onDrop = (slot) => { if (dragged) { place(slot, dragged); setDragged(null) } }
  return <div className="lineup-view">
    <Panel title={<><UsersRound aria-hidden="true" />{team.short} all-time lineup</>}
      aside={<div className="lineup-progress" role="status">{occupied.size}/{slots.length} filled<span><i style={{ width: 100 * occupied.size / slots.length + '%' }} /></span></div>}>
    <div className="lineup-builder" style={{ '--lineup-accent': accentFor(team) }}>
      <div className="lineup-actions"><button className="pixel-button" onClick={copyShare}><Share2 size={16} aria-hidden="true" />Share lineup</button><button className="text-button" onClick={() => { setLineup(clearLineup(team)); setCopyStatus(''); setSelectedSlot('') }}>Clear lineup</button>{storageError ? <span role="status">This device could not save the lineup.</span> : null}{copyStatus ? <span role="status">{copyStatus}</span> : null}</div>
      <div className="lineup-workbench">
      <div className="lineup-field" data-sport={team.sport} role="group" aria-label="Position map">
        <FieldLines sport={team.sport} />
        {slots.map(slot => {
          const [x, y] = FORMATION[team.sport][slot]
          const entry = lineup.slots[slot]
          return <button key={slot} type="button" aria-pressed={selectedSlot === slot}
            aria-label={`Select ${slot}, ${entry?.name ?? 'empty'}`} data-filled={Boolean(entry)}
            style={{ left: x + '%', top: y + '%' }}
            onClick={() => setSelectedSlot(slot)} onDrop={() => onDrop(slot)}
            onDragOver={event => event.preventDefault()} draggable={Boolean(entry)}
            onDragStart={() => setDragged(entry)} onDragEnd={() => setDragged(null)}>
            <b>{slot}</b>
            {entry ? <span key={entry.id}>{entry.name.split(' ').at(-1)}</span> : <Plus size={14} aria-hidden="true" />}
          </button>
        })}
      </div>
      <div className="lineup-add" aria-label="Add player to lineup">
        <h3>Pick a position</h3>
        <span>Select a position on the map or drag a legend onto it.</span>
        <label>Position<select aria-label="Position" value={selectedSlot} onChange={(event) => setSelectedSlot(event.target.value)}><option value="">Select</option>{slots.map((slot) => <option key={slot} value={slot}>{slot}{lineup.slots[slot] ? ' · ' + lineup.slots[slot].name : ''}</option>)}</select></label>
        <label>Legend<select aria-label="Legend" value={selectedPlayer} onChange={(event) => setSelectedPlayer(event.target.value)}><option value="">Select</option>{available.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
        <button className="pixel-button" disabled={!selectedPlayer || !selectedSlot} onClick={addSelected}>Add legend</button>
        <label>Custom player<input value={customName} maxLength={80} onChange={(event) => setCustomName(event.target.value)} placeholder="Player name" /></label>
        <label>Era (optional)<input value={customEra} maxLength={60} onChange={(event) => setCustomEra(event.target.value)} placeholder="1985–90" /></label>
        <button className="pixel-button" disabled={!customName.trim() || !selectedSlot} onClick={addCustom}>Add custom</button>
      </div>
      </div>
      <h3>Legends bench</h3>
      <div className="legend-pool" aria-label="Legends bench">{available.map(entry => <button key={entry.id} type="button" draggable aria-pressed={selectedPlayer === entry.id} onClick={() => setSelectedPlayer(entry.id)} onDragStart={event => { event.dataTransfer.setData("text/plain", entry.id); setDragged(entry) }} onDragEnd={() => setDragged(null)}><strong>{entry.name}</strong></button>)}</div>
      <h3>Depth chart</h3>
      <div className="lineup-slots" aria-label={`${team.short} lineup slots`}>{slots.map((slot) => { const entry = lineup.slots[slot]; return <div className={`lineup-slot${entry ? ' filled' : ''}`} key={slot} onDragOver={(event) => event.preventDefault()} onDrop={() => onDrop(slot)}><div className="lineup-slot-head"><strong>{slot}</strong>{entry ? <button className="text-button" onClick={() => { setLineup(removePlayer(lineup, slot, team)); setCopyStatus('') }}>Remove</button> : null}</div>{entry ? <div draggable onDragStart={() => setDragged(entry)} onDragEnd={() => setDragged(null)} className="lineup-player"><strong>{entry.name}</strong><small>{entry.era}</small><label className="lineup-move">Move to<select aria-label={`Move ${entry.name} to position`} value={slot} onChange={event => place(event.target.value, entry)}>{slots.map(destination => <option key={destination} value={destination}>{destination}</option>)}</select></label>{entry.sourceUrl ? <a href={entry.sourceUrl} target="_blank" rel="noreferrer">{entry.sourceLabel}</a> : <small>User-entered · no stats added</small>}</div> : <span className="lineup-empty">Drop or add a player</span>}</div> })}</div>
      <p className="lineup-source">Legend names come from <a href={ARCHIVE[team.key]?.source?.url} target="_blank" rel="noreferrer">{ARCHIVE[team.key]?.source?.label ?? 'team history'}</a>. Fans choose the positions.</p>
    </div>
  </Panel>
  </div>
}
