// Thin client for ESPN's public (undocumented) endpoints.
//
// Every request goes to a same-origin prefix first — proxied by vite.config.js
// in dev and vercel.json in production — so CORS never enters the picture. If
// that prefix isn't wired up (plain static hosting, a stray 404, an HTML
// fallback served in place of JSON), we retry the same path directly against
// ESPN, which does send permissive CORS headers.

import { currentSeasonFor, seasonIsComplete } from './seasons.js'
import { archiveFirst } from './archiveSnapshots.js'
import { TEAMS } from './teams.js'

const HOSTS = {
  site: { prefix: '/espn', direct: 'https://site.api.espn.com' },
  web: { prefix: '/espnweb', direct: 'https://site.web.api.espn.com' },
  core: { prefix: '/espncore', direct: 'https://sports.core.api.espn.com' },
  // Not ESPN: the leagues' own APIs, for the past seasons ESPN doesn't serve.
  // See players.js for why.
  mlb: { prefix: '/mlbstats', direct: 'https://statsapi.mlb.com' },
  nhl: { prefix: '/nhlweb', direct: 'https://api-web.nhle.com' },
  // Our own serverless functions rather than an upstream — nflverse release
  // redirects and NBA Stats' headers/CORS have to be handled server-side.
  own: { prefix: '', direct: '', proxyOnly: true },
}

/** The NHL keys a season by both of its years: 2015 -> '20142015'. */
const nhlSeason = (season) => `${Number(season) - 1}${Number(season)}`
// Earliest regular-season ending years under these specific NHL identifiers,
// from /v1/club-stats-season/{abbr}. Relocated clubs use distinct feed codes.
const nhlFrom = {
  ANA: 1994, CAR: 1998, CBJ: 2001, CGY: 1981, COL: 1996, DAL: 1994, EDM: 1980,
  FLA: 1994, MIN: 2001, NJD: 1983, NSH: 1999, NYI: 1973, OTT: 1993, SEA: 2022,
  SJS: 1992, TBL: 1993, UTA: 2025, VGK: 2018, WPG: 2012, WSH: 1975,
}
const chicagoClub = team => TEAMS.some(home => home.key === team.key && home.league === team.league &&
  String(home.espnId) === String(team.espnId))
const nbaTeamId = team => team.nbaId ?? (chicagoClub(team) ? '1610612741' : null)

// Only Chicago clubs have local archives. Never probe another club's files
// on a network miss or send an unspecified opponent to a legacy Bulls route.
function archivedFeed(team, season, kind, fallback) {
  return chicagoClub(team) ? archiveFirst(team, season, kind, fallback) : fallback()
}

function nbaHistory(team, season, mode) {
  const teamId = nbaTeamId(team)
  // NBA Stats starts in 1996–97. The preceding Bulls title season is saved.
  if (!teamId || (mode === 'stats' && season < 1997 && !(teamId === '1610612741' && Number(season) === 1996))) return Promise.resolve(null)
  return request('own', '/api/nba-history', { season, mode, teamId })
}

export class ApiError extends Error {
  constructor(message, { status, url, cause } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.url = url
    this.cause = cause
  }
}

function buildQuery(params) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v === undefined || v === null || v === '') continue
    qs.set(k, String(v))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

const REQUEST_TIMEOUT_MS = 12_000
const RETRY_DELAY_MS = 400
const CACHE_TTL_MS = 15 * 60_000
const CACHE_MAX_ENTRIES = 64

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const isRetryable = (error) =>
  error?.status === 408 || error?.status === 429 || error?.status >= 500 || !error?.status

async function fetchBody(url, { text: wantText = false, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  let res
  try {
    res = await fetch(url, {
      headers: { Accept: wantText ? 'text/csv, text/plain, */*' : 'application/json' },
      signal: controller.signal,
    })
  } catch (cause) {
    const message = controller.signal.aborted ? 'Request timed out' : 'Network request failed'
    throw new ApiError(message, { url, cause })
  } finally {
    clearTimeout(timeout)
  }
  if (!res.ok) {
    throw new ApiError(`Upstream responded ${res.status}`, { status: res.status, url })
  }

  const body = await res.text()
  // One source ships CSV rather than JSON; the caller says which it wants.
  if (wantText) {
    if (!body) throw new ApiError('Empty response', { url })
    return body
  }

  try {
    return JSON.parse(body)
  } catch {
    // Static hosts answer unknown paths with index.html; treat that as a miss
    // so the caller can fall back to the direct origin.
    throw new ApiError('Expected JSON but got something else', { url })
  }
}

async function fetchWithRetry(url, options) {
  try {
    return await fetchBody(url, options)
  } catch (firstError) {
    if (!isRetryable(firstError)) throw firstError
    await pause(RETRY_DELAY_MS)
    return fetchBody(url, options)
  }
}

// Keep recently visited seasons around, but bound the cache: fans can browse
// decades of schedules in one session and a cache that only grows eventually
// becomes its own performance problem.
const cache = new Map()

function cached(key) {
  const entry = cache.get(key)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key)
    return null
  }
  // Refresh insertion order so eviction is least-recently-used.
  cache.delete(key)
  cache.set(key, entry)
  return entry.pending
}

function remember(key, pending, ttl = CACHE_TTL_MS) {
  cache.set(key, { pending, expiresAt: Date.now() + ttl })
  while (cache.size > CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value)
}

async function request(hostKey, path, params, options = {}) {
  const host = HOSTS[hostKey]
  const url = path + buildQuery(params)
  const key = `${hostKey}:${url}`
  // A live score is the one thing here that isn't immutable, so polling asks to
  // go past the cache rather than being served the payload it already has.
  if (!options.fresh) {
    const hit = cached(key)
    if (hit) return hit
  }

  const pending = (async () => {
    try {
      return await fetchWithRetry(host.prefix + url, options)
    } catch (proxyError) {
      // Some sources are only reachable through the proxy — nflverse redirects
      // to a host that sends no CORS headers — so there is nothing to retry.
      if (host.proxyOnly) throw proxyError
      // Any failure here is worth a second opinion: a 404 can mean the rewrite
      // isn't configured rather than "no such season", and a 502/504 means the
      // proxy itself couldn't reach ESPN — the case where going direct helps
      // most. The direct attempt is authoritative, so its error is the one
      // worth surfacing, but keep the proxy's around for debugging.
      try {
        return await fetchWithRetry(host.direct + url, options)
      } catch (directError) {
        directError.proxyError = proxyError
        throw directError
      }
    }
  })()

  const ttl = /\/(scoreboard|summary|teams\/\d+(?:\/schedule)?)\/?$/.test(path) ? 30_000
    : /\/standings\/?$/.test(path) ? 60_000 : CACHE_TTL_MS
  remember(key, pending, ttl)
  // Don't cache failures — but only evict this attempt. Without the identity
  // check a failed refresh would throw away a newer, good payload that other
  // panels are already awaiting. Unreachable before polling existed.
  pending.catch(() => {
    if (cache.get(key)?.pending === pending) cache.delete(key)
  })
  return pending
}

const leaguePath = (team) => `/apis/site/v2/sports/${team.sport}/${team.league}`

/** Team profile: logo, colours, current record, next game. */
export function getTeam(team, { fresh } = {}) {
  return request('site', `${leaguePath(team)}/teams/${team.espnId}`, undefined, { fresh })
}

/** Current reporting is independent of the season selected in the archive. */
export function getNews(team, { fresh } = {}) {
  return request('site', `${leaguePath(team)}/news`, { team: team.espnId, limit: 30 }, { fresh })
}

/**
 * Today's games across a league, with live scores.
 *
 * The schedule and team endpoints leave the score off entirely while a game is
 * in progress — they carry only the probable pitchers — so this is the only
 * place a running score can be read. One request covers every game in the
 * league, which is cheaper than a summary per game.
 */
export function getScoreboard(team, { fresh, date } = {}) {
  return request('site', `${leaguePath(team)}/scoreboard`, date ? { dates: date } : undefined, { fresh })
}

/** Every game for one season and season type (1 pre, 2 regular, 3 post). */
export function getSchedule(team, season, seasonType = 2, { fresh } = {}) {
  // FiveThirtyEight stops after the 2020 postseason and uses different
  // franchise codes from nflverse, including OAK for the 2020 Raiders.
  if (team.sport === 'football' && Number(season) <= 2020 && [2, 3].includes(Number(seasonType))) {
    return request('own', '/api/nfl-schedule', {
      season,
      team: ({ LA: 'LAR', LV: 'OAK', WAS: 'WSH' })[team.abbr] ?? team.abbr,
      seasonType,
    })
  }
  return request(
    'site',
    `${leaguePath(team)}/teams/${team.espnId}/schedule`,
    { season, seasontype: seasonType },
    { fresh },
  )
}

/**
 * Roster. ESPN honours `season` for some leagues and quietly returns the
 * current roster for others — the response echoes back which season it actually
 * gave us, and the UI surfaces that rather than pretending.
 */
export function getRoster(team, season) {
  // ESPN answers 200 with no athletes for any past season, so baseball history
  // comes from MLB instead. The current roster still comes from ESPN, which
  // carries college and headshots that StatsAPI doesn't.
  if (usesArchiveData(team, season)) {
    return archivedFeed(team, season, 'roster', () => getArchiveRoster(team, season))
  }

  return request('site', `${leaguePath(team)}/teams/${team.espnId}/roster`, { season })
}

function getArchiveRoster(team, season) {
  if (team.sport === 'baseball') {
    return request('mlb', `/api/v1/teams/${team.mlbId}/roster`, {
      rosterType: 'fullSeason',
      season,
      hydrate: 'person',
    })
  }
  if (team.sport === 'hockey') {
    return request('nhl', `/v1/roster/${team.abbr}/${nhlSeason(season)}`)
  }
  if (team.sport === 'football') {
    // Trimmed to this club before it leaves the server; see api/nfl-roster.js.
    return request('own', '/api/nfl-roster', { season, team: team.abbr })
  }
  if (team.sport === 'basketball') {
    return nbaHistory(team, season, 'roster')
  }

  return request('site', `${leaguePath(team)}/teams/${team.espnId}/roster`, { season })
}

/** True for any season that has already finished. */
export const isHistorical = (team, season) =>
  Number(season) !== Number(currentSeasonFor(team))

export const usesArchiveData = (team, season, now = new Date()) =>
  isHistorical(team, season) || seasonIsComplete(team, season, now)

/**
 * Season team statistics (totals, per-game, league ranks).
 *
 * The `site.web.api` `/apis/common/v3/…/teams/{id}/statistics` path this used to
 * call now answers 404 for every league. The core API carries the same numbers,
 * but keys the season type in the path rather than a query parameter.
 */
export function getTeamStats(team, season, seasonType = 2) {
  return request(
    'core',
    `/v2/sports/${team.sport}/leagues/${team.league}/seasons/${season}/types/${seasonType}/teams/${team.espnId}/statistics`,
  )
}

/**
 * One game in full: line score by inning/quarter/period, team statistics, and
 * the attendance-and-officials footer. Same endpoint for every league, though
 * the shape inside differs — see `boxscore()` in espn.js.
 */
export function getSummary(team, eventId, { fresh } = {}) {
  return request('site', `${leaguePath(team)}/summary`, { event: eventId }, { fresh })
}

/**
 * Season statistics for every player on the roster.
 *
 * Prefer season-specific sources for finished years and weekly club splits
 * for current football. Other live teams can use ESPN roster splits.
 */
export function getPlayerStats(team, season) {
  if (team.sport === 'football' && !usesArchiveData(team, season)) return getFootballPlayers(team, season)
  if (usesArchiveData(team, season)) {
    return archivedFeed(team, season, 'players', () => getArchivePlayerStats(team, season))
  }

  if (team.sport === 'baseball') {
    return request('mlb', `/api/v1/teams/${team.mlbId}/roster`, {
      rosterType: 'fullSeason',
      season,
      hydrate: `person(stats(type=season,season=${season},gameType=R))`,
    })
  }

  return request('web', `/apis/common/v3/sports/${team.sport}/${team.league}/teams/${team.espnId}/roster`, {
    season,
  })
}

function getArchivePlayerStats(team, season) {
  // Hockey's own API is season-scoped; ESPN's isn't, so use it for past years.
  // `2` is the regular season.
  if (team.sport === 'hockey' && usesArchiveData(team, season)) {
    return request('nhl', `/v1/club-stats/${team.abbr}/${nhlSeason(season)}/2`)
  }

  if (team.sport === 'baseball') {
    return request('mlb', `/api/v1/teams/${team.mlbId}/roster`, {
      // A finished season wants everyone who appeared, not today's 26.
      rosterType: usesArchiveData(team, season) ? 'fullSeason' : 'active',
      season,
      // One request instead of one per player.
      hydrate: `person(stats(type=season,season=${season},gameType=R))`,
    })
  }

  if (team.sport === 'football') {
    if (Number(season) < 1999) {
      return Promise.resolve({ season: Number(season), team: team.abbr, players: [], availableFrom: 1999 })
    }
    return request('own', '/api/nfl-player-stats', { season, team: team.abbr })
  }

  if (team.sport === 'basketball' && usesArchiveData(team, season)) {
    return nbaHistory(team, season, 'stats')
  }

  return request('web', `/apis/common/v3/sports/${team.sport}/${team.league}/teams/${team.espnId}/roster`, {
    season,
  })
}

/** League standings for a season, division level. */
export function getStandings(team, season, { level = 3, fresh } = {}) {
  return request('site', `/apis/v2/sports/${team.sport}/${team.league}/standings`, {
    season,
    level,
    seasontype: 2,
  }, { fresh })
}

// The weekly feed includes opponent and EPA fields for the player charts.
// Use an archived season file if the weekly release is temporarily missing.
export async function getFootballPlayers(team, season) {
  if (season < 1999) return getArchivePlayerStats(team, season)
  try {
    const stats = await request('own', '/api/nfl-player-stats', { season, team: team.abbr, weekly: 1 })
    if (stats?.players?.length) return stats
  } catch { /* Fall back to saved or archived totals. */ }
  if (chicagoClub(team) && team.key === 'bears' && team.abbr === 'CHI' && [2025, 2026].includes(Number(season))) {
    const saved = await savedFootballPlayers(season).catch(() => null)
    if (saved) return saved
  }
  return archivedFeed(team, season, 'players', () => getArchivePlayerStats(team, season))
}

export function savedFootballPlayers(season) {
  return request('own', '/data/players/bears-' + season + '.json')
}

export async function getPlayerDirectory(team, season) {
  const year = Number(season)
  if (!Number.isInteger(year) || year < (team.oldestSeason ?? 1900) || year > currentSeasonFor(team)) return null
  if (team.sport === 'football') {
    if (!team.abbr || (team.abbr === 'HOU' && year < 2002)) return null
    const data = await getFootballPlayers(team, season)
    if ((data?.team && data.team !== team.abbr) || (data?.season && Number(data.season) !== year)) return null
    return data
  }
  if (team.sport === 'baseball' && !team.mlbId) return null
  if (team.sport === 'hockey' && (!team.abbr || year < nhlFrom[team.abbr] || year === 2005)) return null
  let data
  if (team.sport === 'hockey' && !usesArchiveData(team, season)) {
    data = await request('nhl', '/v1/club-stats/' + team.abbr + '/' + nhlSeason(season) + '/2')
      .catch(() => getPlayerStats(team, season))
  } else data = await getPlayerStats(team, season)
  // ESPN occasionally ignores a requested season. Compare only identifiers
  // published by the source and use its own conventions for split years.
  if (data?.team?.id != null && String(data.team.id) !== String(team.espnId)) return null
  if (data?.season?.year && Number(data.season.year) !== year) return null
  if (team.league === 'mlb' && data?.teamId && String(data.teamId) !== String(team.mlbId)) return null
  if (team.league === 'nhl' && data?.skaters && data.season && String(data.season) !== nhlSeason(year)) return null
  if (team.league === 'nba' && data?.players) {
    if (data.teamId && String(data.teamId) !== String(nbaTeamId(team))) return null
    if (data.season && data.season !== `${year - 1}-${String(year).slice(-2)}`) return null
  }
  return data
}

export function getPlayerLog(team, season, playerId, group) {
  if (!/^\d+$/.test(String(playerId))) return Promise.resolve(null)
  if (team.league === 'mlb') {
    return request('mlb', '/api/v1/people/' + playerId + '/stats', {
      stats: 'gameLog', group: group.toLowerCase(), season, gameType: 'R',
    })
  }
  if (team.league === 'nhl') return request('nhl', '/v1/player/' + playerId + '/game-log/' + nhlSeason(season) + '/2')
  if (team.league === 'nba' && !usesArchiveData(team, season)) {
    return request('web', '/apis/common/v3/sports/basketball/nba/athletes/' + playerId + '/gamelog', { season })
  }
  return Promise.resolve(null)
}
