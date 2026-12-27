// Live nflverse analytics for Bears seasons so newly completed weeks appear
// automatically in win probability, drive replay, passing charts, and Next Gen
// Stats without waiting for a checked-in snapshot refresh.
import { createGunzip, gunzipSync } from 'node:zlib'
import { Readable } from 'node:stream'
import { createInterface } from 'node:readline'
import { csvRow, parseCsv } from '../src/players.js'
import { parseImpactRows, parsePassingRows, parseTrackingRows } from '../src/bearsAnalytics.js'

const PBP_SOURCE = 'https://github.com/nflverse/nflverse-data/releases/download/pbp/'
const NGS_SOURCE = 'https://github.com/nflverse/nflverse-data/releases/download/nextgen_stats/'
const VALID_KINDS = new Set(['impact', 'passing', 'tracking'])
const FETCH_TIMEOUT_MS = 20_000

async function streamPbp(year, keep) {
  const url = `${PBP_SOURCE}play_by_play_${year}.csv.gz`
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`nflverse pbp responded ${response.status}`)
  if (!response.body) throw new Error('nflverse pbp returned an empty stream')

  const input = Readable.fromWeb(response.body).pipe(createGunzip())
  const rl = createInterface({ input, crlfDelay: Infinity })
  let header = null
  const rows = []
  try {
    for await (const line of rl) {
      if (!header) {
        if (line) header = csvRow(line)
        continue
      }
      if (!line || !line.includes('CHI')) continue
      const cells = csvRow(line)
      const row = {}
      for (let i = 0; i < header.length; i++) row[header[i]] = cells[i] ?? ''
      if (!keep || keep(row)) rows.push(row)
    }
  } finally {
    rl.close()
    input.destroy()
  }
  return { url, rows }
}

async function fetchNgs(category, year) {
  const url = `${NGS_SOURCE}ngs_${category.toLowerCase()}.csv.gz`
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`nflverse ngs_${category.toLowerCase()} responded ${response.status}`)
  const csv = gunzipSync(new Uint8Array(await response.arrayBuffer())).toString()
  const targetSeason = String(year)
  return parseCsv(csv, r =>
    r.team_abbr === 'CHI' && r.season_type === 'REG' && String(r.season) === targetSeason && Number(r.week) > 0,
  )
}

export default async function handler(req, res) {
  const { searchParams } = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`)
  const kind = searchParams.get('kind')
  const season = searchParams.get('season')
  const year = Number(season)
  const maxYear = new Date().getUTCFullYear() + 1

  if (!VALID_KINDS.has(kind ?? '') || !/^\d{4}$/.test(season ?? '') || year < 2020 || year > maxYear) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json')
    return res.end(JSON.stringify({ error: 'Valid kind (impact, passing, tracking) and 4-digit season (2020+) required' }))
  }

  try {
    const asOf = new Date().toISOString()
    let payload
    if (kind === 'impact') {
      const { url, rows } = await streamPbp(year, r =>
        r.season_type === 'REG' && +r.season === year && (r.home_team === 'CHI' || r.away_team === 'CHI'),
      )
      payload = parseImpactRows(rows, year, url, asOf)
    } else if (kind === 'passing') {
      const [ngsPassing, pbp] = await Promise.all([
        fetchNgs('Passing', year),
        streamPbp(year, r =>
          r.posteam === 'CHI' && r.season_type === 'REG' && r.pass_attempt === '1' &&
          r.sack !== '1' && r.qb_spike !== '1' && r.two_point_attempt !== '1' &&
          r.play_type !== 'no_play' && r.air_yards !== '' &&
          ['left', 'middle', 'right'].includes(r.pass_location),
        ),
      ])
      payload = {
        asOf,
        source: NGS_SOURCE,
        season: year,
        weeks: parsePassingRows(ngsPassing, pbp.rows, year),
      }
    } else {
      const [Passing, Rushing, Receiving] = await Promise.all([
        fetchNgs('Passing', year),
        fetchNgs('Rushing', year),
        fetchNgs('Receiving', year),
      ])
      payload = {
        asOf,
        source: NGS_SOURCE,
        season: year,
        tracking: parseTrackingRows({ Passing, Rushing, Receiving }, year),
      }
    }

    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600')
    return res.end(JSON.stringify(payload))
  } catch (error) {
    console.error('[api/nfl-bears-analytics] upstream failure', { kind, season, error: String(error?.message ?? error) })
    const timedOut = error?.name === 'AbortError' || error?.name === 'TimeoutError'
    res.statusCode = timedOut ? 504 : 502
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    return res.end(JSON.stringify({ error: timedOut ? 'nflverse request timed out' : String(error?.message ?? error) }))
  }
}

export const config = { maxDuration: 30 }
