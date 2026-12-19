import { useState } from 'react'
import { ArrowRight, CalendarDays, CloudSun, MapPin, Tv } from 'lucide-react'
import { formatDate, formatTime } from '../format.js'
import { previewDetails } from '../gameDay.js'
import { BettingOdds } from './BettingOdds.jsx'
import { Venue } from './Venue.jsx'

function recordText(competitor) {
  const list = competitor?.record ?? competitor?.records
  if (!Array.isArray(list)) return null
  const entry = list.find(item => item?.type === 'total' || item?.name === 'overall') ?? list[0]
  return entry?.displayValue ?? entry?.summary ?? null
}

function broadcastFrom(comp) {
  const list = comp?.broadcasts
  if (!Array.isArray(list)) return null
  for (const entry of list) {
    const first = entry?.names?.[0] ?? entry?.media?.shortName
    if (first) return first
  }
  return null
}

export function NextUpCard({ team, game, onOpen }) {
  const [summary, setSummary] = useState(null)
  const preview = previewDetails(game, team)
  const matched = summary && String(summary?.header?.id) === String(game.id) ? summary : null
  const comp = matched?.header?.competitions?.[0] ?? null
  const competitors = Array.isArray(comp?.competitors) ? comp.competitors : []
  const us = competitors.find(item => String(item?.team?.id) === String(team.espnId))
  const them = competitors.find(item => String(item?.team?.id) === String(game.opponent?.id))
  const ourRecord = recordText(us) ?? game.record ?? null
  const oppRecord = recordText(them) ?? null

  const summaryVenue = matched?.gameInfo?.venue
  const venueName = game.venue || summaryVenue?.fullName || null
  const venueCity = game.venueCity || [summaryVenue?.address?.city, summaryVenue?.address?.state].filter(Boolean).join(', ') || null
  const broadcast = game.broadcast || broadcastFrom(comp) || null

  const rawWeather = matched?.gameInfo?.weather
  const weather = rawWeather
    ? [rawWeather.temperature != null ? `${rawWeather.temperature}°F` : null, rawWeather.displayValue].filter(Boolean).join(' · ')
    : null

  const startText = `${formatDate(game.date)} · ${game.timeTbd ? 'Time TBD' : formatTime(game.date) + ' CT'}`
  const note = game.note || preview.status || null

  return (
    <section className="analytics-card next-up-card" aria-label="Next game">
      <div className="next-up-head">
        <div className="next-up-tag">
          <span className="next-up-dot" aria-hidden="true" />
          <h3>Next up</h3>
          {game.week ? <span className="next-up-pill">Week {game.week}</span> : null}
          {game.neutral ? <span className="next-up-pill">Neutral site</span> : null}
        </div>
        <button type="button" className="next-up-cta" onClick={() => onOpen(game)}>
          Game preview &amp; odds <ArrowRight size={15} />
        </button>
      </div>

      <div className="next-up-body">
        <div className="next-up-info">
          <div className="next-up-matchup">
            <div className="next-up-club">
              <img
                src={`/clubs/${team.key}.png`}
                alt=""
                width="40"
                height="40"
                loading="lazy"
                onError={event => { event.currentTarget.hidden = true }}
              />
              <div>
                <strong>{team.short}</strong>
                {ourRecord ? <span>{ourRecord}</span> : null}
              </div>
            </div>
            <span className="next-up-vs" aria-label={game.home ? 'versus' : 'at'}>
              {game.home ? 'vs' : '@'}
            </span>
            <div className="next-up-club is-opponent">
              {game.opponent?.logo ? (
                <img
                  src={game.opponent.logo}
                  alt=""
                  width="40"
                  height="40"
                  loading="lazy"
                  onError={event => { event.currentTarget.hidden = true }}
                />
              ) : null}
              <div>
                <strong>{game.opponent?.name ?? 'TBD'}</strong>
                {oppRecord ? <span>{oppRecord}</span> : null}
              </div>
            </div>
          </div>

          <dl className="next-up-facts">
            <div>
              <dt><CalendarDays size={13} aria-hidden="true" />Start</dt>
              <dd>{startText}</dd>
            </div>
            <div>
              <dt><MapPin size={13} aria-hidden="true" />Venue</dt>
              <dd>
                {venueName ? <Venue name={venueName} /> : 'Venue TBD'}
                {venueCity ? <small>{venueCity}</small> : null}
              </dd>
            </div>
            <div>
              <dt><Tv size={13} aria-hidden="true" />Broadcast</dt>
              <dd>{broadcast || 'Broadcast TBD'}</dd>
            </div>
            {weather ? (
              <div>
                <dt><CloudSun size={13} aria-hidden="true" />Weather</dt>
                <dd>{weather}</dd>
              </div>
            ) : null}
          </dl>

          {note ? <p className="next-up-note">{note}</p> : null}
        </div>

        <div className="next-up-odds">
          <BettingOdds team={team} game={game} embedded onData={setSummary} />
        </div>
      </div>
    </section>
  )
}
