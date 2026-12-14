import { useState } from 'react'
import { ChevronDown, ChevronRight, Swords } from 'lucide-react'
import { useSchedule } from '../useSchedule.js'
import { seasonLabel } from '../seasons.js'
import { isPartialSchedule } from '../coverage.js'
import { SpoilerGate } from '../FanContext.jsx'
import { formatDate } from '../format.js'
import { gameKey, isCancelled, scoredGames, seasonSummary } from '../fan.js'
import { signedValue } from '../teamTrends.js'
import { Async } from './ui.jsx'
import { GameCard } from './GameCard.jsx'
import { ClubLogo } from './ClubLogo.jsx'
import { ChartSurface } from './AnalyticsCharts.jsx'
import './matchups.css'

const opponentKey = game => String(game.opponent.id ?? game.opponent.name)

function Series({ team, matches, rival }) {
  const [totals, setTotals] = useState(false)
  const summary = seasonSummary(matches)
  const finals = scoredGames(matches)
  const biggest = finals.filter(g => g.result === 'W').sort((a, b) => (b.ourScore - b.theirScore) - (a.ourScore - a.theirScore))[0]
  const unit = { mlb: 'Runs', nfl: 'Points', nba: 'Points', nhl: 'Goals' }[team.league]
  const rows = totals ? [{ ourScore: summary.scored, theirScore: summary.allowed }] : finals
  const scale = Math.max(1, ...rows.flatMap(row => [Number(row.ourScore), Number(row.theirScore)]))
  return <>
    <div className="summary">
      <div><span>Series record</span><strong>{summary.played ? summary.record : '—'}</strong></div>
      <div><span>Differential</span><strong>{summary.played ? signedValue(summary.differential) : '—'}</strong></div>
      <div><span>Biggest win</span><strong>{biggest ? `${biggest.ourScore}–${biggest.theirScore}` : '—'}</strong></div>
    </div>
    {!!finals.length && <div className="series-plot">
      <div className="analytics-head">
        <h3>{unit} head to head</h3>
        <button className="analytics-link" aria-pressed={totals} onClick={() => setTotals(!totals)}>
          {totals ? 'Per game' : 'Series totals'} <ChevronRight size={15} />
        </button>
      </div>
      <div className="series-key"><span>{team.short}</span><span>{rival}</span></div>
      <ChartSurface className="series-rows" key={String(totals)}>
        {rows.map((row, i) => {
          const label = totals ? 'Total' : row.week ? 'Wk ' + row.week : formatDate(row.date).split(', ').at(-1)
          const content = <>
            <b>{row.ourScore}</b>
            <span><i style={{ width: 100 * row.ourScore / scale + '%' }} /></span>
            <strong>{label}</strong>
            <span><i style={{ width: 100 * row.theirScore / scale + '%' }} /></span>
            <b>{row.theirScore}</b>
          </>
          return totals ? <div key="total">{content}</div> :
            <button key={row.id} style={{ '--delay': i * 38 + 'ms' }}
              aria-label={`Find game on ${formatDate(row.date)}, ${team.short} ${row.ourScore}, ${rival} ${row.theirScore}`}
              onClick={() => document.getElementById('rival-game-' + row.id)?.focus()}>
              {content}
            </button>
        })}
      </ChartSurface>
      <p className="compare-caption">{team.league === 'nhl' && 'Losses include overtime and shootouts. '}{totals ? 'Combined scoring across completed games.' : 'Select a game to see its details.'}</p>
    </div>}
  </>
}

export function Rivalry({ team, season }) {
  const { state, games } = useSchedule(team, season)
  const crosstown = team.key === 'cubs' ? '4' : team.key === 'whitesox' ? '16' : ''
  const [opponent, setOpponent] = useState(crosstown)
  const opponents = [...new Map(games.map(g => [opponentKey(g), g.opponent])).entries()].sort((a, b) => a[1].name.localeCompare(b[1].name))
  const featured = team.key === 'bears'
    ? ['GB', 'DET', 'MIN'].map(code => opponents.find(([, club]) => club.abbr === code)).filter(Boolean) : []
  const selected = opponent || featured[0]?.[0] || opponents[0]?.[0] || ''
  const matches = games.filter(g => opponentKey(g) === selected)
  const rival = matches[0]?.opponent ?? { name: team.key === 'cubs' ? 'White Sox' : 'Cubs' }
  const next = matches.find(g => !g.completed && !isCancelled(g))
  const partial = isPartialSchedule(team, season)
  const crossLogo = team.key === 'cubs' ? '/clubs/whitesox.png' : '/clubs/cubs.png'
  return <div className="analytics compare-view rivalry-detail" data-team={team.key}>
    <Async state={state} what="rivalry games" isEmpty={() => !games.length} empty="No schedule available for this season.">{() => <>
      <div className="analytics-card chart-card">
        <div className="analytics-head matchup-heading">
          <h3><Swords />{seasonLabel(team, season)} rivalries</h3>
          <div className="compare-tools">
            {crosstown && <button aria-pressed={selected === crosstown} onClick={() => setOpponent(crosstown)}>Crosstown · Cubs × Sox</button>}
            {featured.map(([id, club]) => <button key={id} aria-pressed={selected === id} onClick={() => setOpponent(id)}>{club.abbr}</button>)}
            <label className="chart-select">{rival.name}<ChevronDown size={15} />
              <select aria-label="Rival" value={selected} onChange={e => setOpponent(e.target.value)}>
                {crosstown && !opponents.some(([id]) => id === crosstown) && <option value={crosstown}>{team.key === 'cubs' ? 'White Sox' : 'Cubs'}</option>}
                {opponents.map(([id, club]) => <option key={id} value={id}>{club.name}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="series-hero">
          <ClubLogo src={'/clubs/' + team.key + '.png'} abbreviation={team.abbr} />
          <div>
            <span>{selected === crosstown ? 'The Crosstown series' : 'Head to head'}</span>
            <h2>{team.short} × {rival.name}</h2>
            <small>{matches.length} regular-season {matches.length === 1 ? 'matchup' : 'matchups'}</small>
          </div>
          <ClubLogo src={selected === crosstown ? crossLogo : rival.logo} abbreviation={rival.abbr ?? rival.name.slice(0, 3)} />
        </div>
        {partial ? <p className="compare-caption">Partial archive. Season-series records and totals are unavailable.</p> :
          <SpoilerGate scope={`rivalry:${team.key}:${season}:${selected}`} label="series results">
            <Series key={selected} team={team} matches={matches} rival={rival.name} />
          </SpoilerGate>}
      </div>
      {next && <><h3>{next.state === 'in' ? 'Playing now' : 'Next matchup'}</h3><GameCard game={next} team={team} /></>}
      <h3>All matchups</h3>
      {!next && <p className="compare-caption">No upcoming matchups published in this regular season.</p>}
      {matches.length ? matches.map(g => <div id={'rival-game-' + g.id} tabIndex={-1} key={gameKey(team, g)}>
        <GameCard team={team} game={g} />
      </div>) : <div className="state">No matchups published against this opponent.</div>}
    </>}</Async>
  </div>
}
