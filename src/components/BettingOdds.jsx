import { useEffect, useState } from 'react'
import { ChartNoAxesCombined, RefreshCw } from 'lucide-react'
import { getSummary } from '../api.js'
import { formatDate, formatTime } from '../format.js'
import { impliedShare, isUpcoming, pregameOdds } from '../odds.js'
import { useAsync } from '../useAsync.js'
import { useLivePoll } from '../useLivePoll.js'
import '../odds.css'

const signed = n => n == null ? '—' : n > 0 ? '+' + n : String(n)
const percent = n => (100 * n).toFixed(1) + '%'

function OddsPanel({ team, game, embedded = false, onData }) {
  const [opening, setOpening] = useState(false)
  const [expired, setExpired] = useState(false)
  const state = useAsync(({ fresh }) => getSummary(team, game.id, { fresh }), [team.key, game.id])
  useEffect(() => {
    if (state.data) onData?.(state.data)
  }, [onData, state.data])
  useEffect(() => {
    function expire() {
      const delay = Date.parse(game.date) - Date.now()
      if (delay <= 0) setExpired(true)
      else timer = setTimeout(expire, Math.min(delay, 2147000000))
    }
    let timer
    expire()
    return () => clearTimeout(timer)
  }, [game.date])
  useLivePoll(state.refresh, !expired, 60_000)
  if (expired || !isUpcoming(game)) return null

  const odds = pregameOdds(state.data, team, game)
  const isOpen = odds?.opening && (opening || !odds.latest)
  const rows = isOpen ? odds.opening : odds?.latest
  const share = impliedShare(rows)
  const clubs = game.home ? [game.opponent, team] : [team, game.opponent]
  const [away, home] = clubs.map(c => c.abbr || c.name)
  const spreadName = { mlb: 'Run line', nhl: 'Puck line' }[team.league] ?? 'Spread'
  return <section className={'odds-panel' + (embedded ? ' odds-embedded' : '')} aria-label="Pregame betting odds">
    <div className="odds-top">
      <div className="odds-title"><ChartNoAxesCombined size={20} />Betting odds</div>
      {!embedded && <span>{away} {game.neutral ? 'vs' : '@'} {home} · {formatDate(game.date)} · {formatTime(game.date)} CT</span>}
      <div className="odds-tools">
        {odds?.opening && odds.latest && <div className="odds-switch">
          <button aria-pressed={!opening} onClick={() => setOpening(false)}>Latest</button>
          <button aria-pressed={opening} onClick={() => setOpening(true)}>Opening</button>
        </div>}
        <button disabled={state.loading} aria-label="Refresh betting odds" title="Refresh betting odds" onClick={state.refresh}><RefreshCw size={15} /></button>
      </div>
    </div>
    {rows ? <>
      <div className="odds-markets">
        <div className="odds-prices" role="table" aria-label={isOpen ? 'Opening lines' : 'Latest lines'}>
          <div role="row">
            {['Team', spreadName, 'Total', 'Moneyline'].map(name => <span role="columnheader" key={name}>{name}</span>)}
          </div>
          {rows.map((row, i) => <div role="row" key={i}>
            <strong role="rowheader">{i ? home : away}</strong>
            <span role="cell">{signed(row.spread)}{row.spread != null && <small>{signed(row.spreadPrice)}</small>}</span>
            <span role="cell">{row.total == null ? '—' : <>{i ? 'U ' : 'O '}{row.total}<small>{signed(row.totalPrice)}</small></>}</span>
            <strong role="cell">{signed(row.moneyline)}</strong>
          </div>)}
        </div>
        {share != null && <div className="odds-share">
          <span>Implied win share</span>
          <div><b>{away} {percent(share)}</b><b>{percent(1 - share)} {home}</b></div>
          <div className="odds-track"><i style={{ width: percent(share) }} /></div>
          <small>Based on moneylines with the sportsbook margin removed.</small>
        </div>}
      </div>
      <div className="odds-note" role="status">
        {odds.provider && odds.provider + ' via '}ESPN · {isOpen ? 'Opening' : 'Latest'} · Checked {formatTime(state.updatedAt)} CT
        {state.refreshError ? ' · Refresh failed, prices may be stale' : ' · Lines can change'}
      </div>
    </> : <div className="odds-note" role="status">{state.loading ? 'Checking lines…' : state.error || state.refreshError ? 'Unable to load betting odds. Try refreshing.' : 'No pregame lines available from ESPN.'}</div>}
  </section>
}

export function BettingOdds({ team, game, embedded = false, onData }) {
  return isUpcoming(game)
    ? <OddsPanel key={team.key + game.id + game.date} team={team} game={game} embedded={embedded} onData={onData} />
    : null
}

export function OddsDisclosure({ team, game }) {
  const [open, setOpen] = useState(false)
  if (!isUpcoming(game)) return null
  return <details className="odds-disclosure" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Betting odds</summary>
    {open && <BettingOdds team={team} game={game} />}
  </details>
}
