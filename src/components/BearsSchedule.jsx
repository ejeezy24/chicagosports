import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChartColumn, ChevronLeft, ChevronRight } from 'lucide-react'
import { closeGameMargin } from '../analytics.js'
import { recordFromGames } from '../espn.js'
import { formatDate } from '../format.js'
import { ChartSurface } from './AnalyticsCharts.jsx'
import { ClubLogo } from './ClubLogo.jsx'
import '../bears-schedule.css'

const northIds = new Set(['8', '9', '16'])
const northTeams = new Set(['DET', 'GB', 'MIN'])
const oneScore = closeGameMargin({ league: 'nfl' })
const margin = game => Number(game.ourScore) - Number(game.theirScore)
const signed = number => number > 0 ? '+' + number : String(number)
const record = games => games.length ? recordFromGames(games).text.replaceAll('-', '–') : '—'

function isNorthOpponent({ opponent }) {
  const code = opponent.abbr?.toUpperCase()
  return code ? northTeams.has(code) : northIds.has(String(opponent.id))
}

function moveBetweenGames(event) {
  const button = event.currentTarget
  const targets = {
    ArrowLeft: button.previousElementSibling,
    ArrowRight: button.nextElementSibling,
    Home: button.parentElement.firstElementChild,
    End: button.parentElement.lastElementChild,
  }
  if (!Object.hasOwn(targets, event.key)) return
  event.preventDefault()
  targets[event.key]?.focus()
}

function MarginPlot({ entries, onGame }) {
  const [active, setActive] = useState(null)
  const [scrollable, setScrollable] = useState(false)
  const weeks = useRef(null)
  // Keep the active game visible when switching between desktop and phone
  // layouts. The arrow controls allow score inspection without opening a game.
  useEffect(() => {
    const scroller = weeks.current
    const observer = new ResizeObserver(() => {
      setScrollable(scroller.scrollWidth > scroller.clientWidth + 1)
      scroller.scrollLeft = scroller.querySelector('[data-active=true]').offsetLeft - scroller.clientWidth / 2
    })
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [entries.length])
  const selected = entries.find(({ game }) => game.id === active) ?? entries.at(-1)
  const move = direction => {
    const index = entries.indexOf(selected) + direction
    setActive(entries[index].game.id)
    weeks.current.children[index].scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  const { game } = selected
  const largest = Math.max(...entries.map(row => Math.abs(margin(row.game))))
  const limit = Math.max(4, Math.ceil(largest / 4) * 4)
  return <>
    <ChartSurface className="bears-plot">
      {[limit, limit / 2, 0, -limit / 2, -limit].map(value =>
        <div key={value} aria-hidden="true" className={'axis-rule' + (value === 0 ? ' baseline' : '')}
          style={{ top: (50 - value / limit * 50) + '%' }}><span>{signed(value)}</span></div>
      )}
      <div className="bears-weeks" ref={weeks}>
        {entries.map(({ game, label }, index) => {
          const diff = margin(game)
          const opponent = game.opponent
          const side = game.home || game.neutral ? 'vs' : 'at'
          return <button key={game.id} className="bears-week" data-result={game.result}
            data-active={selected.game.id === game.id}
            aria-label={`${label}, ${formatDate(game.date)}, Bears ${side} ${opponent.name}, ${game.ourScore}–${game.theirScore}, margin ${signed(diff)}`}
            onPointerEnter={() => setActive(game.id)} onFocus={() => setActive(game.id)}
            onKeyDown={moveBetweenGames} onClick={() => onGame(game)}>
            <span className="bears-column" aria-hidden="true">
              <span className="bears-bar" style={{ height: Math.abs(diff) / limit * 50 + '%', '--delay': index * 32 + 'ms' }}>
                <b>{signed(diff)}</b>
              </span>
            </span>
            <ClubLogo src={opponent.logo} abbreviation={opponent.abbr || opponent.name.slice(0, 3)} />
            <span>{label}</span>
          </button>
        })}
      </div>
    </ChartSurface>
    <div className="bears-inspect">
      {scrollable && <button className="bears-step" aria-label="Previous Bears result"
        disabled={selected === entries[0]} onClick={() => move(-1)}><ChevronLeft size={18} /></button>}
      <button className="bears-scoreline" onClick={() => onGame(game)}>
        <span>{selected.label} · {formatDate(game.date)}</span>
        <strong>Bears {game.ourScore}–{game.theirScore} {game.opponent.name}</strong>
        <b data-result={game.result}>{signed(margin(game))} pts</b>
        <span>{game.hasBoxscore === false ? 'Schedule' : 'Game details'} <ArrowRight size={15} /></span>
      </button>
      {scrollable && <button className="bears-step" aria-label="Next Bears result"
        disabled={selected === entries.at(-1)} onClick={() => move(1)}><ChevronRight size={18} /></button>}
    </div>
  </>
}

export function BearsSchedule({ games, season, onGame }) {
  const [northOnly, setNorthOnly] = useState(false)
  // Some older files have no week numbers. Preserve game order across filters
  // without labelling a bye as a played week.
  const all = games.map((game, index) => ({
    game, label: game.week ? 'Wk ' + game.week : 'G' + (index + 1),
  }))
  const division = all.filter(({ game }) => isNorthOpponent(game))
  const entries = northOnly ? division : all
  const close = entries.map(row => row.game).filter(game => Math.abs(margin(game)) <= oneScore)
  return <section className="analytics-card chart-card bears-schedule" aria-label={season + ' Bears point margins'}>
    <div className="analytics-head">
      <h3><ChartColumn />Weekly point margin</h3>
      <div className="bears-filters" role="group" aria-label="Weekly opponents">
        <button aria-pressed={!northOnly} onClick={() => setNorthOnly(false)}>All games</button>
        <button aria-pressed={northOnly} onClick={() => setNorthOnly(true)}>NFC North</button>
      </div>
    </div>
    <div className="plot-key bears-key">
      <span><i className="key-square" />Win</span>
      <span><i className="key-square" />Loss</span>
      <span><b>{record(division.map(row => row.game))}</b> vs NFC North</span>
      <span><b>{record(close)}</b> in one-score games (≤{oneScore} pts)</span>
    </div>
    {entries.length ? <MarginPlot key={String(northOnly)} entries={entries} onGame={onGame} />
      : <p className="bears-empty">No completed games against NFC North opponents in {season}.</p>}
  </section>
}
