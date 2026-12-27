import test from 'node:test'
import assert from 'node:assert/strict'
import { extractBearsSummary, bearsEfficiency, missingBearsEfficiencyGames } from '../src/bearsData.js'
import {
  hasNewerCompletedWeek,
  joinPassingToSchedule,
  maxTrackingWeek,
  mergeImpactArchives,
  mergePassingWeeks,
  mergeTrackingSeason,
  parseImpactRows,
  parsePassingRows,
  parseTrackingRows,
} from '../src/bearsAnalytics.js'
import { snapshotFor } from '../src/resultsSnapshot.js'
import { teamByKey } from '../src/teams.js'
import analyticsHandler from '../api/nfl-bears-analytics.js'

const bears = teamByKey('bears')

function makeSummary({ id = '401873169', season = 2026, seasonType = 2, completed = true, oppId = '8', chiQuarters = ['7', '7', '3', '7'], oppQuarters = ['3', '7', '7', '0'], chiPlays = 57, chiRushingAttempts = 25, chiPass = '20/30', chiSacks = '2-14', chiYards = 350, chiPassYards = 230, chiRushYards = 120, chiTurnovers = 1, chiInt = 1, chiFum = 0 } = {}) {
  const sum = arr => String(arr.reduce((total, v) => total + Number(v), 0))
  const stats = (list) => Object.entries(list).map(([name, displayValue]) => ({ name, displayValue: String(displayValue) }))
  return {
    header: {
      id,
      season: { year: season, type: seasonType },
      competitions: [{
        status: { type: { completed } },
        competitors: [
          { team: { id: '3' }, score: sum(chiQuarters), linescores: chiQuarters.map(displayValue => ({ displayValue })) },
          { team: { id: oppId }, score: sum(oppQuarters), linescores: oppQuarters.map(displayValue => ({ displayValue })) },
        ],
      }],
    },
    boxscore: {
      teams: [
        {
          team: { id: '3' },
          statistics: stats({
            thirdDownEff: '6-12', fourthDownEff: '1-1', redZoneAttempts: '2-3',
            firstDowns: 20, totalOffensivePlays: chiPlays, totalYards: chiYards,
            netPassingYards: chiPassYards, rushingYards: chiRushYards,
            rushingAttempts: chiRushingAttempts, completionAttempts: chiPass,
            sacksYardsLost: chiSacks, turnovers: chiTurnovers,
            interceptions: chiInt, fumblesLost: chiFum,
          }),
        },
        {
          team: { id: oppId },
          statistics: stats({
            thirdDownEff: '5-11', fourthDownEff: '0-1', redZoneAttempts: '2-2',
            firstDowns: 17, totalOffensivePlays: 53, totalYards: 290,
            netPassingYards: 195, rushingYards: 95,
            rushingAttempts: 22, completionAttempts: '18/28',
            sacksYardsLost: '3-21', turnovers: 2,
            interceptions: 1, fumblesLost: 1,
          }),
        },
      ],
    },
  }
}

const sampleGame = {
  id: '401873169',
  season: 2026,
  seasonType: 2,
  week: 17,
  date: '2027-01-03T21:25:00Z',
  completed: true,
  state: 'post',
  home: true,
  opponent: { id: '8', abbr: 'DET', name: 'Lions' },
  ourScore: '24',
  theirScore: '17',
  result: 'W',
}

test('extractBearsSummary validates regulation and overtime box scores and rejects mismatched payloads', () => {
  const valid = extractBearsSummary(makeSummary(), sampleGame)
  assert.equal(valid.season, 2026)
  assert.equal(valid.opponentId, '8')
  assert.equal(valid.bears.plays, 57)
  assert.equal(valid.opponents.sacksAllowed, 3)

  const otGame = { ...sampleGame, ourScore: '27', theirScore: '24' }
  const ot = extractBearsSummary(makeSummary({ chiQuarters: ['7', '7', '3', '7', '3'], oppQuarters: ['3', '7', '7', '0', '7'] }), otGame)
  assert.equal(ot.bears.quarters.length, 5)
  assert.equal(ot.opponents.quarters.length, 5)

  assert.equal(extractBearsSummary(makeSummary({ id: '999' }), sampleGame), null)
  assert.equal(extractBearsSummary(makeSummary({ completed: false }), sampleGame), null)
  assert.equal(extractBearsSummary(makeSummary({ seasonType: 3 }), sampleGame), null)
  assert.equal(extractBearsSummary(makeSummary({ chiQuarters: ['7', '7', '3', '6'] }), sampleGame), null)
  assert.equal(extractBearsSummary(makeSummary({ chiPlays: 56 }), sampleGame), null)
  assert.equal(extractBearsSummary(makeSummary({ chiYards: 999 }), sampleGame), null)
  assert.equal(extractBearsSummary(makeSummary({ chiTurnovers: 2 }), sampleGame), null)
  assert.equal(extractBearsSummary(makeSummary({ chiQuarters: ['7', '7', '3', '7', '0'] }), sampleGame), null)
})

test('bearsEfficiency overlays extra live summaries and missingBearsEfficiencyGames skips snapshots and older years', () => {
  const existing = snapshotFor(bears, 2026)
  const extra = new Map([['401873169', extractBearsSummary(makeSummary(), sampleGame)]])
  const merged = bearsEfficiency([...existing, sampleGame], extra)
  assert.equal(merged.played, existing.length + 1)

  const historical = { ...sampleGame, id: 'old-2020', season: 2020 }
  assert.deepEqual(missingBearsEfficiencyGames([...existing, historical, sampleGame], null, new Date('2026-12-26T20:00:00Z')), [sampleGame])
  assert.deepEqual(missingBearsEfficiencyGames([...existing, sampleGame], extra, new Date('2026-12-26T20:00:00Z')), [])
})

test('parseImpactRows, mergeImpactArchives and week detectors match checked-in schema', () => {
  const rows = Array.from({ length: 65 }, (_, i) => ({
    season_type: 'REG', season: '2026', week: '17', game_date: '2027-01-03',
    home_team: 'CHI', away_team: 'DET', home_score: '24', away_score: '17',
    total_home_score: i < 64 ? '21' : '24', total_away_score: '17',
    posteam: 'CHI', qtr: i < 60 ? '1' : '4', time: '05:00', down: '1', ydstogo: '10',
    play_type: 'pass', pass: '1', xpass: '0.55', epa: '0.45',
    home_wp: '0.50', home_wp_post: '0.56', yards_gained: '8', yardline_100: '60',
    fixed_drive: '1', fixed_drive_result: 'Touchdown', passer_player_name: 'C.Williams',
    receiver_player_name: 'R.Odunze',
  }))
  const parsed = parseImpactRows(rows, 2026, 'https://example.com/pbp.csv.gz', '2027-01-04T00:00:00Z')
  assert.equal(parsed.meta.schemaVersion, 1)
  assert.equal(parsed.games['17'].opponent, 'DET')
  assert.equal(parsed.games['17'].plays.length, 65)

  const merged = mergeImpactArchives(
    { meta: { capturedAt: '2026-12-20T00:00:00Z' }, games: { 16: { date: '2026-12-25', opponent: 'GB' } } },
    parsed,
  )
  assert.deepEqual(Object.keys(merged.games).sort(), ['16', '17'])
  assert.equal(merged.meta.capturedAt, '2027-01-04T00:00:00Z')
  assert.equal(hasNewerCompletedWeek([sampleGame], new Set([16])), true)
  assert.equal(hasNewerCompletedWeek([sampleGame], [17]), false)
})

test('parsePassingRows, joinPassingToSchedule and mergePassingWeeks validate IDs and opponents', () => {
  const ngs = [{
    team_abbr: 'CHI', season_type: 'REG', season: '2026', week: '17',
    player_gsis_id: 'qb-1', player_display_name: 'Caleb Williams', player_jersey_number: '18',
    avg_time_to_throw: '2.75', avg_intended_air_yards: '8.5', completion_percentage_above_expectation: '4.2',
    expected_completion_percentage: '62.5', aggressiveness: '14.0', max_completed_air_distance: '48.2',
    completions: '1', attempts: '1', pass_yards: '12', pass_touchdowns: '1', interceptions: '0',
  }]
  const pbp = [{
    posteam: 'CHI', defteam: 'DET', season_type: 'REG', week: '17', passer_player_id: 'qb-1',
    pass_attempt: '1', sack: '0', qb_spike: '0', two_point_attempt: '0', play_type: 'pass',
    air_yards: '12', pass_location: 'right', pass_touchdown: '1', interception: '0', complete_pass: '1',
    receiver_player_name: 'R.Odunze', qtr: '4', time: '02:00', yards_gained: '12', epa: '2.1',
  }]
  const parsed = parsePassingRows(ngs, pbp, 2026)
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].opponent, 'DET')
  assert.deepEqual(joinPassingToSchedule(parsed, [{ ...sampleGame, id: 'unknown' }]), [])
  assert.deepEqual(joinPassingToSchedule(parsed, [{ ...sampleGame, opponent: { abbr: 'GB' } }]), [])
  assert.deepEqual(joinPassingToSchedule(parsed, [sampleGame], new Set([17])), [])
  const joined = joinPassingToSchedule(parsed, [sampleGame])
  assert.equal(joined[0].id, '401873169')
  const merged = mergePassingWeeks([{ id: '1', week: 16, name: 'Caleb Williams', attempts: 28 }], joined)
  assert.deepEqual(merged.map(w => w.week), [17, 16])
})

test('parseTrackingRows, mergeTrackingSeason and maxTrackingWeek merge new weeks cleanly', () => {
  const live = parseTrackingRows({
    Passing: [{
      team_abbr: 'CHI', season_type: 'REG', season: '2026', week: '17', player_gsis_id: 'qb-1',
      completion_percentage: '66.7', expected_completion_percentage: '62.5',
      avg_time_to_throw: '2.7', avg_intended_air_yards: '8.1', aggressiveness: '15.2',
    }],
    Rushing: [],
    Receiving: [],
  }, 2026)
  const merged = mergeTrackingSeason({ Passing: { 'qb-1': { 16: [60, 58, 2.6, 7.5, 12] } } }, live)
  assert.deepEqual(Object.keys(merged.Passing['qb-1']), ['16', '17'])
  assert.equal(maxTrackingWeek(merged), 17)
})

test('nfl-bears-analytics handler rejects invalid kind or season with HTTP 400', async () => {
  for (const query of ['?kind=bogus&season=2026', '?kind=impact&season=26', '?kind=impact&season=2019']) {
    let body = ''
    const headers = {}
    const res = {
      statusCode: 200,
      setHeader(k, v) { headers[k] = v },
      end(chunk) { body = chunk },
    }
    await analyticsHandler({ url: '/api/nfl-bears-analytics' + query, headers: { host: 'localhost' } }, res)
    assert.equal(res.statusCode, 400)
    assert.match(headers['Content-Type'], /application\/json/)
    assert.ok(JSON.parse(body).error)
  }
})
