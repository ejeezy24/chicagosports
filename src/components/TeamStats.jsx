import { useState } from 'react'
import { ChartBar, SlidersHorizontal } from 'lucide-react'
import { getSchedule, getStandings, getTeamStats } from '../api.js'
import { curatedStatCategories, footballStatsFromGames, scheduleEvents, statCategories } from '../espn.js'
import { seasonLabel } from '../seasons.js'
import { teamRanks } from '../teamRanks.js'
import { useAsync } from '../useAsync.js'
import { Async, Panel } from './ui.jsx'
import '../team-stats.css'

function displayRate(key, value) {
  if (key === 'division') return (value * 100).toFixed(1) + '%'
  return (key === 'margin' && value > 0 ? '+' : '') + value.toFixed(2)
}

function RankingChart({ team, season }) {
  const [local, setLocal] = useState(false)
  // A missing standings feed must not prevent access to the statistics feed.
  const { data } = useAsync(async () => {
    const standings = await getStandings(team, season, { level: 2 })
    return {
      league: teamRanks(standings, team, season),
      local: teamRanks(standings, team, season, true),
    }
  }, [team.key, season])
  const chart = local ? data?.local : data?.league
  if (!chart) return null
  const { metrics, count, conference } = chart

  return (
    <section className="team-ranks" aria-label="Team ranking comparison">
      <div className="team-ranks-head">
        <h2><ChartBar size={22} aria-hidden="true" />How the {team.short} rank</h2>
        <div role="group" aria-label="Compare against">
          <button aria-pressed={!local} onClick={() => setLocal(false)}>{team.leagueLabel}</button>
          <button aria-pressed={local} onClick={() => setLocal(true)}>{conference}</button>
        </div>
      </div>
      <div className="rank-cards" aria-live="polite">
        {metrics.map(({ key, label, rank, tied, value, median }, index) => (
          <div key={key} style={{ '--rank-delay': `${index * 85}ms` }}>
            <h3>{label}</h3>
            <div className="rank-score">
              <strong>{displayRate(key, value)}</strong>
              <span><b>{tied ? 'T-' : '#'}{rank}</b> of {count}</span>
            </div>
            <div className="rank-track" aria-hidden="true">
              <div style={{ width: (100 * (count - rank + 1) / count) + '%' }} />
            </div>
            <span>{local ? conference : team.leagueLabel} median <b>{displayRate(key, median)}</b></span>
          </div>
        ))}
      </div>
      <p>{seasonLabel(team, season)} regular season · Ranked from ESPN standings before rounding. Longer bars show higher ranks. T marks a tie.</p>
    </section>
  )
}

export function TeamStats({ team, season }) {
  const [advanced, setAdvanced] = useState(false)
  const state = useAsync(async () => {
    if (team.sport === 'football') {
      const schedule = await getSchedule(team, season, 2)
      return footballStatsFromGames(scheduleEvents(schedule, team.espnId))
    }
    return getTeamStats(team, season)
  }, [team.key, season])

  return (
    <div className="team-statistics">
      <RankingChart team={team} season={season} />
      <Panel
        title={`${seasonLabel(team, season)} team statistics`}
        aside={team.sport === 'football' ? 'Regular-season record · scoring' : 'Totals · per game · ESPN rank'}
        note={team.sport === 'football' ? 'Verified record and scoring totals calculated from the regular-season schedule.' : null}
      >
        <Async
          state={state}
          what="team statistics"
          rows={4}
          isEmpty={(d) => statCategories(d).length === 0}
          empty={`No team statistics published for ${seasonLabel(team, season)}.`}
        >
          {(data) => {
            const categories = advanced ? statCategories(data) : curatedStatCategories(data, team.sport)
            return <>
              <div className="stats-toolbar">
                <p>{advanced ? 'All available statistics.' : 'Key statistics.'} {team.sport !== 'football' && 'ESPN’s comparison group can vary by stat.'}</p>
                <button aria-pressed={advanced} onClick={() => setAdvanced((value) => !value)}>
                  <SlidersHorizontal size={16} aria-hidden="true" />{advanced ? 'Key stats' : 'Advanced stats'}
                </button>
              </div>
              <div className="stat-groups">
                {categories.map((cat) => (
                  <div className="stat-group" key={cat.name}>
                    <h3>{cat.name}</h3>
                    {cat.stats.map((s) => (
                      <div className="stat-row" key={s.key}>
                        <div className="lbl" title={s.label}>
                          {s.label}
                        </div>
                        <div className="val">
                          {s.value}
                          {s.perGame ? (
                            <span className="rank">{s.perGame}/g</span>
                          ) : null}
                          {s.rank ? <span className="rank">{s.rank}</span> : null}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          }}
        </Async>
      </Panel>
    </div>
  )
}
