import { isCancelled } from './fan.js'

export function isUpcoming(game) {
  return !!game?.id && !!game.opponent?.id && game.state === 'pre' && !game.completed &&
    !game.timeTbd && !isCancelled(game) && Date.parse(game.date) > Date.now()
}

function numeric(value) {
  return /^[+-]?\d+(?:\.\d+)?$/.test(String(value)) && Number.isFinite(Number(value)) ? Number(value) : null
}

function price(value) {
  if (/^even$/i.test(value)) return 100
  const n = numeric(value)
  return Math.abs(n) >= 100 ? n : null
}

// ESPN's structured prices preserve the two observations independently.
// Older feeds expose only a single set of current prices.
function market(book, phase, side) {
  const current = phase === 'close'
  const legacy = current ? book[side + 'TeamOdds'] : null
  const spread = book.pointSpread?.[side]?.[phase]
  const line = numeric(book.spread)
  const totalSide = side === 'away' ? 'over' : 'under'
  const total = book.total?.[totalSide]?.[phase]
  const points = numeric(total?.line?.toString().replace(/^[ou]/i, '') ?? (current ? book.overUnder : null))
  const fallback = typeof legacy?.favorite === 'boolean' && line !== null
    ? Math.abs(line) * (legacy.favorite ? -1 : 1) : null
  return {
    moneyline: price(book.moneyline?.[side]?.[phase]?.odds ?? legacy?.moneyLine),
    spread: numeric(spread?.line ?? fallback),
    spreadPrice: price(spread?.odds ?? legacy?.spreadOdds),
    total: points > 0 ? points : null,
    totalPrice: price(total?.odds ?? (current ? book[totalSide + 'Odds'] : null)),
  }
}

function prices(book, phase) {
  const rows = ['away', 'home'].map(side => market(book, phase, side))
  return rows.some(row => row.moneyline !== null || row.spread !== null || row.total !== null) ? rows : null
}

export function pregameOdds(data, team, game) {
  const header = data?.header
  const event = header?.competitions?.[0]
  const status = event?.status?.type
  if (!isUpcoming(game) || String(header?.id) !== String(game.id) ||
      (game.season != null && header.season?.year != null && Number(header.season.year) !== Number(game.season)) ||
      status?.state !== 'pre' || status.completed || isCancelled(status) || isCancelled({ detail: status.name }) ||
      !Array.isArray(data.pickcenter)) return null
  const sides = { home: game.home ? team.espnId : game.opponent.id, away: game.home ? game.opponent.id : team.espnId }
  const matches = (side, id) => id == null || String(id) === String(sides[side])
  if (event.competitors && (!Array.isArray(event.competitors) ||
      event.competitors.some(c => !c || !matches(c.homeAway, c.team?.id ?? c.id)))) return null

  for (const book of data.pickcenter) {
    if (!book || !matches('away', book.awayTeamOdds?.teamId) || !matches('home', book.homeTeamOdds?.teamId)) continue
    const latest = prices(book, 'close')
    const opening = prices(book, 'open')
    if (latest || opening) return { provider: typeof book.provider?.name === 'string' ? book.provider.name : null, latest, opening }
  }
  return null
}

export function impliedShare(rows) {
  if (!rows?.every(row => row.moneyline != null)) return null
  const [away, home] = rows.map(({ moneyline: n }) => n < 0 ? -n / (100 - n) : 100 / (100 + n))
  return away / (away + home)
}
