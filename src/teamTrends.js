import { analyzeSeason, closeGameMargin } from './analytics.js'
import { seasonSummary } from './fan.js'

export const trendMetrics = {
  score: 'Scoring',
  yardsPerPlay: 'Yards per play',
  thirdDown: 'Third downs',
  fourthDown: 'Fourth downs',
  redZone: 'Red zone TDs',
  giveaways: 'Turnovers',
  rushingYards: 'Rushing yards',
  passingYards: 'Net passing yards',
}

const rateKeys = ['thirdDown', 'fourthDown', 'redZone']
const divide = (num, den) => den ? num / den : null
const pct = n => n == null ? '—' : (100 * n).toFixed(1) + '%'
export const signedValue = n => (n > 0 ? '+' : '') + n

// Always pool the attempts in each window. Averaging game percentages would
// give a one-attempt game and a ten-attempt game the same weight.
export function trendValues(games, metric, window) {
  return games.map((_, index) => {
    const sample = games.slice(window ? Math.max(0, index + 1 - window) : 0, index + 1)
    return ['bears', 'opponents'].map(side => {
      const sum = read => sample.reduce((total, row) => total + read(row), 0)
      if (metric === 'score') return sum(row => Number(side === 'bears' ? row.ourScore : row.theirScore)) / sample.length
      if (rateKeys.includes(metric)) {
        const value = divide(sum(row => row[side][metric].made), sum(row => row[side][metric].attempts))
        return value == null ? null : 100 * value
      }
      if (metric === 'yardsPerPlay') return divide(sum(row => row[side].yards), sum(row => row[side].plays))
      return sum(row => row[side][metric]) / sample.length
    })
  })
}

export function trendFormat(metric, value) {
  if (value == null) return '—'
  if (rateKeys.includes(metric)) return value.toFixed(1) + '%'
  if (metric === 'yardsPerPlay') return value.toFixed(2)
  return Number(value.toFixed(1)).toString()
}

function category(name, fields) {
  return { name, stats: Object.entries(fields).map(([label, value]) => ({ key: label, label, value })) }
}

export function derivedCategories(team, games, efficiency) {
  const stats = analyzeSeason(team, games)
  if (!stats) return []
  const close = stats.splits.find(split => split.label === 'Close games')
  const diff = games.map(game => Number(game.ourScore) - Number(game.theirScore))
  const advantage = stats.wins + stats.ties / 2 - stats.expectedWins
  const categories = [category('Scoring profile', {
    'Expected wins': stats.expectedWins.toFixed(2),
    'Wins above expectation': signedValue(Number(advantage.toFixed(2))),
    'Share of total scoring': pct(divide(stats.scored, stats.scored + stats.allowed)),
    'Average margin': signedValue(Number((stats.differential / stats.played).toFixed(2))),
    [`Close games (≤${closeGameMargin(team)})`]: close.played ? close.record : '—',
    'Average winning margin': divide(diff.filter(n => n > 0).reduce((sum, n) => sum + n, 0), stats.wins)?.toFixed(1) ?? '—',
    'Average losing margin': divide(diff.filter(n => n < 0).reduce((sum, n) => sum - n, 0), stats.losses)?.toFixed(1) ?? '—',
  })]
  if (efficiency) {
    for (const [label, side] of [['Bears offense', efficiency.bears], ['Opposing offenses', efficiency.opponents]]) {
      const rate = field => pct(divide(field.made, field.attempts))
      categories.push(category(label + ' · ' + efficiency.played + ' games', {
        'Yards per play': side.yardsPerPlay.toFixed(2),
        'First downs per play': pct(divide(side.firstDowns, side.plays)),
        'Yards per carry': divide(side.rushingYards, side.rushingAttempts)?.toFixed(2) ?? '—',
        'Rush share of plays': pct(divide(side.rushingAttempts, side.plays)),
        'Net yards per dropback': divide(side.passingYards, side.plays - side.rushingAttempts)?.toFixed(2) ?? '—',
        'Sacks per dropback': pct(divide(side.sacksAllowed, side.plays - side.rushingAttempts)),
        'Third down conversions': rate(side.thirdDown),
        'Fourth down conversions': rate(side.fourthDown),
        'Red zone TD rate': rate(side.redZone),
        'Turnover margin': signedValue(side.turnoverMargin),
      }))
    }
  }
  return categories
}

export function showdownSeries(games, key) {
  const left = games[0].slice(0, games[1].length)
  const right = games[1].slice(0, left.length)
  const totals = [0, 0]
  return left.map((game, index) => [game, right[index]].map((entry, side) => {
    const scored = Number(entry.ourScore)
    const allowed = Number(entry.theirScore)
    const value = { wins: Number(entry.result === 'W'), scored, allowed, margin: scored - allowed }
    totals[side] += value[key]
    return totals[side]
  }))
}

export function marginRecords(team, games) {
  const close = closeGameMargin(team)
  const gap = game => Math.abs(Number(game.ourScore) - Number(game.theirScore))
  return [
    ['Home', game => game.home && !game.neutral],
    ['Away', game => !game.home && !game.neutral],
    ['Margin ≤ ' + close, game => gap(game) <= close],
    ['Margin > ' + close, game => gap(game) > close],
  ].map(([label, matches]) => ({ label, ...seasonSummary(games.filter(matches)) }))
}
