import { TEAMS, accentFor } from '../teams.js'
import { useFan } from '../FanContext.jsx'
import { formatDate, formatTime } from '../format.js'
import { ClubLogo } from './ClubLogo.jsx'

const clubOrder = [...TEAMS].sort((a, b) => Number(b.key === 'bears') - Number(a.key === 'bears'))

/** Compact club navigation; current record and next game live in Club details. */
export function TeamPicker({ selected, onSelect, overview }) {
  const fan = useFan()
  return (
    <nav className="club-list" aria-label="Chicago teams">
      {clubOrder.map((team) => {
        const info = overview?.[team.key]
        return (
          <button
            key={team.key}
            className="club-choice"
            style={{ '--card-color': accentFor(team) }}
            aria-pressed={selected === team.key}
            aria-label={team.name}
            aria-describedby={'meta-' + team.key + ' next-' + team.key}
            onClick={() => onSelect(team.key)}
          >
            <ClubLogo src={'/clubs/' + team.key + '.png'} abbreviation={team.abbr} />
            <span>{team.short}</span>
            <div id={'meta-' + team.key} className="tc-meta" hidden>{fan.spoiler ? 'Record hidden' : info?.record ?? team.venue}</div>
            <div id={'next-' + team.key} className="tc-next" hidden>{fan.spoiler ? info?.safeNext ?? team.venue : info?.next ?? ' '}</div>
          </button>
        )
      })}
    </nav>
  )
}

/** Pull the handful of fields the cards need out of a team payload. */
export function summarizeTeam(payload) {
  const team = payload?.team ?? {}
  const record =
    team.record?.items?.find((i) => i.type === 'total') ?? team.record?.items?.[0] ?? null

  const event = team.nextEvent?.[0]
  let next = null
  if (event) {
    const comp = event.competitions?.[0] ?? {}
    const state = comp.status?.type?.state
    const opponent = (comp.competitors ?? []).find(
      (c) => String(c.team?.id) !== String(team.id),
    )
    const us = (comp.competitors ?? []).find((c) => String(c.team?.id) === String(team.id))
    const vs = `${us?.homeAway === 'home' ? 'vs' : '@'} ${
      opponent?.team?.abbreviation ?? opponent?.team?.shortDisplayName ?? 'TBD'
    }`

    if (state === 'in') {
      // This endpoint omits the score while a game is in progress, so the
      // period is all there is to say — a bare "-" just looked broken.
      const detail = comp.status?.type?.shortDetail
      next = `LIVE ${vs}${detail ? ` · ${detail}` : ''}`
    } else {
      const when = `${formatDate(event.date)} ${formatTime(event.date)}`.trim()
      next = `${vs} · ${when}`
    }
  }

  return {
    // Drives whether the header strip keeps polling; the display string alone
    // would mean parsing text back out to know.
    safeNext: event ? `${formatDate(event.date)} · ${formatTime(event.date)}` : null,
    live: event?.competitions?.[0]?.status?.type?.state === 'in',
    logo: team.logos?.[0]?.href ?? null,
    record: record?.summary
      ? `${isPreseasonRecord(record, event) ? 'Preseason ' : ''}${record.summary}${team.standingSummary ? ` · ${team.standingSummary}` : ''}`
      : team.standingSummary ?? null,
    next,
  }
}

function isPreseasonRecord(record, event) {
  const label = [record?.type, record?.name, record?.displayName].filter(Boolean).join(' ')
  return /preseason/i.test(label) || Number(event?.season?.type) === 1
}
