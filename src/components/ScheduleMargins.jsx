import { useState } from 'react'
import { formatDate } from '../format.js'
import { isCancelled, scoredGames } from '../fan.js'

function caption(game) {
  const score = game.completed && game.result ? `${game.result} ${game.ourScore}–${game.theirScore}`
    : game.state === 'in' ? 'Live' : isCancelled(game) ? game.detail : game.completed ? 'Final' : 'Upcoming'
  return `${formatDate(game.date)} ${game.home ? 'vs' : '@'} ${game.opponent.abbr || game.opponent.name} · ${score}`
}

// Display in chronological order even when the fixture list is newest first.
// One tab stop for the chart keeps a full baseball season keyboard navigable.
export function ScheduleMargins({ games, onJump }) {
  const [active, setActive] = useState(null)
  const margins = new Map(scoredGames(games).map(g => [g, Number(g.ourScore) - Number(g.theirScore)]))
  if (!margins.size) return null
  const scale = Math.max(1, ...Array.from(margins.values(), Math.abs))
  const cursor = games.includes(active) ? active : null
  const latest = games.findLast(g => margins.has(g))
  const move = (event, index) => {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: games.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    event.currentTarget.parentElement.children[next]?.focus()
  }

  return <section className="schedule-margins" aria-label="Game margins">
    <div className="margin-key">
      <strong>Game margins</strong>
      <span>{cursor ? caption(cursor) : 'Select a bar to find a game'}</span>
    </div>
    <div className="margin-series" onMouseLeave={() => setActive(null)}>
      {games.map((game, index) => {
        const diff = margins.get(game)
        const kind = diff == null ? 'pending' : diff === 0 ? 'tie' : diff > 0 ? 'win' : 'loss'
        return <button
          key={game.id ?? index}
          aria-label={`Jump to ${caption(game)}`}
          tabIndex={game === (cursor ?? latest) ? 0 : -1}
          data-margin={kind}
          data-active={cursor === game}
          onMouseEnter={() => setActive(game)}
          onFocus={() => setActive(game)}
          onBlur={() => setActive(null)}
          onKeyDown={event => move(event, index)}
          onClick={() => onJump(game)}
        >
          <i style={{ height: (diff ? Math.abs(diff) / scale * 49 : 7) + '%', animationDelay: (380 * index / games.length) + 'ms' }} />
        </button>
      })}
    </div>
  </section>
}
