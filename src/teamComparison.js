import { analyzeSeason } from './analytics.js'
import { scheduleEvents } from './espn.js'
import { isPartialSchedule } from './coverage.js'

// NFL archive rows identify the team by franchise code, not by ESPN ID.
const archiveCodes = { LA: 'LAR', WAS: 'WSH', LV: 'OAK' }

export function comparisonFinals(club, season, payload) {
  if (!payload || isPartialSchedule(club, season)) return []
  const year = payload.season?.year ?? payload.season
  if (year != null && Number.isFinite(Number(year)) && Number(year) !== Number(season)) return []
  if (payload.team?.id != null && String(payload.team.id) !== String(club.espnId)) return []
  const ids = new Set([String(club.espnId), club.abbr, club.espnAbbr])
  if (club.league === 'nfl' && Number(season) <= 2021) {
    ids.add(archiveCodes[club.abbr])
    if (typeof payload.team === 'string' && !ids.has(payload.team)) return []
  }
  // normalizeEvent can fall back to the home club in a generic scoreboard
  // response. Never credit that team's games to a different comparison pick.
  const games = scheduleEvents(payload, club.espnId).filter(game =>
    (game.usId == null ? Array.isArray(payload.games) : ids.has(String(game.usId))) &&
    String(game.opponent?.id) !== String(club.espnId))
  return analyzeSeason(club, games, season)?.games ?? []
}

export function comparisonSample(club, games, season, range) {
  const stats = analyzeSeason(club, range ? games.slice(-range) : games, season)
  if (!stats) return null
  const close = stats.splits.find(split => split.label === 'Close games')
  return {
    ...stats,
    closePct: close.played ? close.winPct : null,
    expectedPct: stats.expectedWins / stats.played,
  }
}

export function comparisonMetrics(club, samples, totals) {
  const unit = club.league === 'mlb' ? 'Runs' : club.league === 'nhl' ? 'Goals' : 'Points'
  const points = key => samples.map(s => s[key] / (totals ? 1 : s.played))
  const scored = points('scored')
  const allowed = points('allowed')
  const scale = Math.max(...scored, ...allowed, 1)
  const pct = rate => (100 * rate).toFixed(1) + '%'
  const score = n => totals ? n.toLocaleString('en-US') : n.toFixed(2)
  return [
    { label: 'Win rate', values: samples.map(s => s.winPct), scale: 1, format: pct },
    { label: unit + ' scored', values: scored, scale, format: score },
    { label: unit + ' allowed', values: allowed, scale, format: score },
    { label: 'Expected win rate', values: samples.map(s => s.expectedPct), scale: 1, format: pct },
    { label: 'Close-game win rate', values: samples.map(s => s.closePct), scale: 1, format: pct },
  ]
}
