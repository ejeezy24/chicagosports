import { useEffect, useRef, useState } from 'react'
import { BookOpen, Clock3, Flag, Headset, History, Play, RotateCcw, Settings2, Shield, SkipForward, X } from 'lucide-react'
import { availableCalls, createGame, DEFENSE, OFFENSE, play } from '../coachGame.js'
import { CoachStats } from './CoachStats.jsx'
import { CoachField } from './CoachField.jsx'
import '../coach-sim.css'

const opponents = { GB: 'Green Bay', DET: 'Detroit', MIN: 'Minnesota' }
const scenarios = {
  comeback: ['Two-minute drill', 'Chicago trails by three. Drive 70 yards to take the lead or kick to tie.'],
  defend: ['Protect the lead', 'Chicago leads by four. Stop a touchdown in the final two minutes.'],
  full: ['Full game', 'Call both sides for four 3-minute quarters. Chicago receives first.'],
}
const special = [
  { id: 'punt', name: 'Punt', description: 'Trade possession for field position.' },
  { id: 'fieldgoal', name: 'Field goal', description: 'Try for three points. Long kicks are less reliable.' },
  { id: 'spike', name: 'Spike', description: 'Give up a down to stop the clock.' },
  { id: 'kneel', name: 'Kneel', description: 'Take a one-yard loss to keep the clock moving.' },
]
const cards = Object.fromEntries([...OFFENSE, ...DEFENSE, ...special].map(c => [c.id, c]))
const patterns = {
  inside: 'M18 24V5m-4 4 4-4 4 4M8 20v-6m20 6v-6',
  outside: 'M13 24v-6l13-7V3m-4 4 4-4 4 4M6 20v-7',
  slants: 'M5 23v-8L17 4m-6 0h6v6M30 23v-6l-9-8',
  screen: 'M15 23l13-4V5m-4 4 4-4 4 4M6 20V6',
  playaction: 'M16 24l-7-6 14-7V3m-4 4 4-4 4 4M5 12V5',
  deep: 'M8 24V3M4 7l4-4 4 4M26 24V3m-4 4 4-4 4 4',
  run: 'M5 6l10 14m0-6v6H9M31 6 21 20m0-6v6h6',
  blitz: 'M5 5l11 18m-5-2 5 2v-6M31 5 20 23m0-6v6l5-2M18 4v9',
  man: 'M4 6l6 6M4 12l6-6M26 6l6 6M26 12l6-6M7 23v-7m22 7v-7',
  zone: 'M2 14q8-16 16 0 8-16 16 0M9 23q9-13 18 0',
  deepzone: 'M2 14q6-18 16 0 10-18 16 0M10 23V12m16 11V12',
  spy: 'M4 4l9 8M32 4l-9 8M18 4v9m-4 6a4 4 0 1 0 8 0 4 4 0 1 0 -8 0',
}
const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
const period = q => q === 5 ? 'OT' : 'Q' + q
const downs = ['', '1st', '2nd', '3rd', '4th']
const downText = game => downs[game.down] + ' & ' + (game.distance === 100 - game.ball ? 'Goal' : game.distance)
const callText = e => e.type === 'timeout' ? 'Timeout' : [cards[e.offense]?.name, cards[e.defense]?.name].filter(Boolean).join(' vs ')
const saveKey = 'cs.coach.v1'

function resume() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(saveKey))
    if (Object.hasOwn(opponents, saved?.opponent) && Object.hasOwn(scenarios, saved.mode)
      && Array.isArray(saved.log) && [saved.opponent, 'CHI'].includes(saved.possession)
      && saved.ball > 0 && saved.ball < 100) return saved
  } catch { /* Storage may be disabled. */ }
  return createGame()
}

function Setup({ game, start, close }) {
  const [mode, setMode] = useState(game.mode)
  const [opponent, setOpponent] = useState(game.opponent)
  const dialog = useRef(null)
  useEffect(() => { dialog.current.showModal() }, [])
  return <dialog className="sim-setup" ref={dialog} aria-labelledby="new-game" onCancel={close}>
    <div className="sim-flex">
      <h3 id="new-game">New game</h3>
      <button aria-label="Close setup" onClick={close}><X size={20} /></button>
    </div>
    <label>Opponent<select value={opponent} onChange={e => setOpponent(e.target.value)}>
      {Object.entries(opponents).map(([id, team]) => <option key={id} value={id}>{team}</option>)}
    </select></label>
    <label>Scenario<select value={mode} onChange={e => setMode(e.target.value)}>
      {Object.entries(scenarios).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <p>{scenarios[mode][1]}</p>
    {game.log.length > 0 && !game.final && <p>Starting a game will replace this one.</p>}
    <button className="sim-primary" onClick={() => start({ mode, opponent })}>Start game <Play size={16} fill="currentColor" /></button>
  </dialog>
}

function Side({ name, score, timeouts, active }) {
  return <div className="sim-side" data-ball={active}>
    <div>{name}<div className="sim-tos" aria-label={timeouts + ' timeouts'}>
      {[1, 2, 3].map(n => <i key={n} data-on={n <= timeouts} />)}
    </div></div>
    <strong key={score}>{score}</strong>
  </div>
}

function Scoreboard({ game }) {
  const home = game.possession === 'CHI'
  const field = game.ball < 50 ? game.possession + ' ' + game.ball
    : game.ball > 50 ? (home ? game.opponent : 'CHI') + ' ' + (100 - game.ball) : 'Midfield'
  return <div className="sim-score">
    <Side name="Chicago" score={game.chi} timeouts={game.timeouts} active={!game.final && home} />
    <div className="sim-clock">
      <b>{game.final ? 'FINAL' : period(game.quarter) + '  ' + clock(game.seconds)}</b>
      <span>{game.final ? (game.chi === game.opp ? 'Tie game' : (game.chi > game.opp ? 'CHI' : game.opponent) + ' wins')
        : downText(game) + ' · ' + field}</span>
    </div>
    <Side name={opponents[game.opponent]} score={game.opp} timeouts={game.oppTimeouts} active={!game.final && !home} />
  </div>
}

function Playbook({ game, pending, call, select, snap, skip, restart }) {
  const offense = game.possession === 'CHI'
  const legal = availableCalls(game)
  const Icon = offense ? BookOpen : Shield
  if (game.final) return <section className="analytics-card sim-book sim-end">
    <Flag size={38} />
    <h3>{game.chi === game.opp ? 'Tie game' : game.chi > game.opp ? 'Chicago wins!' : opponents[game.opponent] + ' wins'}</h3>
    <p>Final · CHI {game.chi} – {game.opponent} {game.opp}</p>
    <button className="sim-primary" onClick={restart}><RotateCcw size={17} /> Play again</button>
  </section>
  return <section className="analytics-card sim-book">
    <div className="sim-flex">
      <h3><Icon />{offense ? 'Offense' : 'Defense'}</h3>
      <button className="sim-control" onClick={() => snap('timeout')} disabled={pending || !legal.includes('timeout')}>
        <Clock3 size={15} /> Timeout ({game.timeouts})
      </button>
    </div>
    <div className="sim-calls">
      {(offense ? OFFENSE : DEFENSE).map(card => <button key={card.id}
        disabled={pending} aria-pressed={card.id === call} onClick={() => select(card.id)}>
        <svg viewBox="0 0 36 28" aria-hidden="true"><path d={patterns[card.id]} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {card.name}
      </button>)}
    </div>
    {offense && <div className="sim-special">
      {special.filter(c => legal.includes(c.id)).map(c => <button key={c.id} disabled={pending}
        aria-pressed={call === c.id} onClick={() => select(c.id)}>
        {c.name}{c.id === 'fieldgoal' && ' · ' + (117 - game.ball) + ' yd'}
      </button>)}
    </div>}
    <p className="sim-hint">{cards[call]?.description}</p>
    <button className="sim-primary" onClick={pending ? skip : () => snap(call)}>
      {pending ? <>Skip animation <SkipForward size={16} /></> : <>Snap ball <Play size={15} fill="currentColor" /></>}
    </button>
    <small>{game.running ? 'Clock running · A timeout prevents runoff at the next snap.' : 'Clock stopped · Take your time choosing a play.'}</small>
  </section>
}

export default function CoachSim() {
  const [game, setGame] = useState(resume)
  const [pending, setPending] = useState(null)
  const [selected, select] = useState(null)
  const [setup, setSetup] = useState(false)
  const board = useRef(null)
  const call = availableCalls(game).includes(selected) ? selected : game.final ? null : game.possession === 'CHI' ? 'slants' : 'zone'

  useEffect(() => {
    // Save the resolved snap even if navigation interrupts its animation.
    try { sessionStorage.setItem(saveKey, JSON.stringify(pending || game)) } catch { /* Optional */ }
    if (pending) {
      const timer = setTimeout(() => { setGame(pending); setPending(null); select(null) }, 2100)
      return () => clearTimeout(timer)
    }
  }, [game, pending])

  function snap(id) {
    if (pending || game.final) return
    const next = play(game, id)
    const immediate = id === 'timeout' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (immediate) {
      setGame(next)
      if (id !== 'timeout') select(null)
    } else setPending(next)
    if (board.current.getBoundingClientRect().top < 0) board.current.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  function start(options) {
    select(null)
    setGame(createGame(options))
    setSetup(false)
  }
  return <div className="coach-sim">
    <div className="sim-flex sim-title">
      <h2><Headset />Coach sim<span>{scenarios[game.mode][0]}</span></h2>
      <button className="sim-control" disabled={!!pending} onClick={() => setSetup(true)}><Settings2 size={16} /> New game</button>
    </div>
    {setup && <Setup game={game} start={start} close={() => setSetup(false)} />}
    <div className="sim-layout">
      <div ref={board} className="analytics-card sim-board">
        <Scoreboard game={game} />
        <CoachField game={game} call={call} replay={pending?.last ?? null} />
        <div className="sim-report" role="status" aria-live="polite">
          <b>{pending ? 'In play' : game.last ? callText(game.last) : 'Your assignment'}</b>
          <span>{pending ? callText(pending.last) : game.last?.text ?? scenarios[game.mode][1]}</span>
        </div>
      </div>
      <Playbook game={game} call={call} select={select} snap={snap} pending={!!pending}
        skip={() => { setGame(pending); setPending(null); select(null) }}
        restart={() => start(game)} />
    </div>
    <div className="sim-note"><span>Blue marks the line of scrimmage. Yellow marks the first down.</span>
      <span>Simulated game · Automatic extra points · Two-minute sudden death if tied</span></div>
    {game.log.length > 0 && <CoachStats game={game} />}
    <section className="analytics-card sim-history">
      <h3><History />Play by play</h3>
      {!game.log.length && <p>Each snap will show your call, the opponent’s response and the result.</p>}
      {game.log.map((event, i) => <div className="sim-event" key={game.log.length - i}>
        <b>{period(event.quarter)} · {clock(event.seconds)}</b>
        <span>{event.possession} · {downText(event)}</span>
        <strong>{callText(event)}</strong>
        <span>{event.text}</span>
      </div>)}
    </section>
  </div>
}
