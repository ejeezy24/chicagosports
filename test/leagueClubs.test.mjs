import test from 'node:test'
import assert from 'node:assert/strict'
import { TEAMS, teamByKey } from '../src/teams.js'
import { leagueClubs } from '../src/leagueClubs.js'

const sizes = { mlb: 30, nba: 30, nfl: 32, nhl: 32 }
const club = (key, abbr) => leagueClubs(teamByKey(key)).find(row => row.abbr === abbr)

test('each league contains every current club once in alphabetical order', () => {
  const keys = new Set()
  for (const [league, size] of Object.entries(sizes)) {
    const local = TEAMS.find(row => row.league === league)
    const rows = leagueClubs(local)
    assert.equal(rows.length, size)
    assert.equal(leagueClubs(rows[0]), rows)
    assert.deepEqual(rows, [...rows].sort((a, b) => a.name.localeCompare(b.name, 'en-US')))
    for (const key of ['espnId', 'abbr', 'espnAbbr', 'name', 'logo']) {
      assert.equal(new Set(rows.map(row => row[key])).size, size, league + ' ' + key)
    }
    for (const row of rows) {
      assert.equal(row.league, league)
      assert.equal(row.sport, local.sport)
      assert.equal(row.seasonStyle, local.seasonStyle)
      assert.match(row.espnId, /^\d+$/)
      assert.match(row.short, /\S/)
      assert.match(row.color, /^#[0-9A-F]{6}$/)
      assert.equal(row.logo, `https://a.espncdn.com/i/teamlogos/${league}/500/${row.espnAbbr.toLowerCase()}.png`)
      assert.ok(!keys.has(row.key), row.key)
      keys.add(row.key)
    }
  }
  assert.equal(keys.size, 124)
})

test('Chicago clubs keep existing keys, IDs and local metadata from either MLB entry point', () => {
  for (const team of TEAMS) {
    const local = leagueClubs(team).find(row => row.espnId === team.espnId)
    for (const [key, value] of Object.entries(team)) assert.deepEqual(local[key], value)
  }
  assert.equal(leagueClubs(teamByKey('cubs')), leagueClubs(teamByKey('whitesox')))
  assert.equal(club('whitesox', 'CHC').key, 'cubs')
  assert.equal(club('cubs', 'CHW').key, 'whitesox')
})

test('NFL and NHL stats codes remain distinct from ESPN abbreviations', () => {
  const aliases = key => Object.fromEntries(leagueClubs(teamByKey(key))
    .filter(team => team.abbr !== team.espnAbbr)
    .map(team => [team.abbr, team.espnAbbr]))
  assert.deepEqual(aliases('bears'), { LA: 'LAR', WAS: 'WSH' })
  assert.deepEqual(aliases('blackhawks'), { LAK: 'LA', NJD: 'NJ', SJS: 'SJ', TBL: 'TB', UTA: 'UTAH' })
  assert.equal(club('bears', 'LA').short, 'Rams')
  assert.equal(club('bears', 'LAC').short, 'Chargers')
  assert.equal(club('blackhawks', 'SEA').espnId, '124292')
  assert.equal(club('blackhawks', 'UTA').espnId, '129764')
})

test('MLB and NBA use their own IDs in addition to ESPN IDs', () => {
  for (const [key, field] of [['cubs', 'mlbId'], ['bulls', 'nbaId']]) {
    const ids = leagueClubs(teamByKey(key)).map(row => row[field])
    assert.equal(new Set(ids).size, 30)
    for (const id of ids) assert.match(id, field === 'nbaId' ? /^16106127\d\d$/ : /^1\d\d$/)
  }
  assert.equal(club('cubs', 'ATH').mlbId, '133')
  assert.equal(club('cubs', 'NYY').mlbId, '147')
  assert.equal(club('bulls', 'CHI').nbaId, '1610612741')
  assert.equal(club('bulls', 'GSW').nbaId, '1610612744')
  assert.equal(club('bulls', 'CHA').nbaId, '1610612766')
  assert.equal(club('bulls', 'NOP').nbaId, '1610612740')
})
