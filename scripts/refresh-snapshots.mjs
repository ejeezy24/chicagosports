// Run all snapshot generators in dependency order with rollback on failure
// and explicit schema/coverage validation:
//   npm run snapshots
//   npm run snapshots:validate
import { execFileSync } from 'node:child_process'
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const validateOnly = process.argv.includes('--validate-only')

const PIPELINE = [
  'scripts/snapshot-results.mjs',
  'scripts/snapshot-bears.mjs',
  'scripts/snapshot-passing.mjs',
  'scripts/snapshot-players.mjs',
  'scripts/snapshot-tracking.mjs',
  'scripts/snapshot-impact.mjs',
]

const ALLOWLIST = [
  'src/resultsSnapshot.json',
  'src/bearsSnapshot.json',
  'src/passing.json',
  'src/bearsTracking.json',
  'src/impact2025.json',
  'src/impact2026.json',
  'public/data/players/bears-2025.json',
  'public/data/players/bears-2026.json',
]

async function readJson(relPath) {
  return JSON.parse(await readFile(path.join(root, relPath), 'utf8'))
}

function summarizeResults(data) {
  const out = {}
  for (const [teamKey, years] of Object.entries(data.seasons ?? {})) {
    for (const [year, entry] of Object.entries(years)) {
      const rows = entry.rows ?? []
      const last = rows.at(-1)
      out[`${teamKey}:${year}`] = {
        gameCount: rows.length,
        latestDate: last?.[1]?.slice(0, 10) ?? null,
        latestWeek: last?.[8]?.week ?? null,
      }
    }
  }
  return out
}

function summarizeImpact(data, year) {
  const weeks = Object.keys(data.games ?? {}).map(Number).sort((a, b) => a - b)
  const latestWeek = weeks.at(-1)
  return {
    [`bears:${year}:impact`]: {
      gameCount: weeks.length,
      latestDate: latestWeek != null ? data.games[latestWeek].date : null,
      latestWeek: latestWeek ?? null,
    },
  }
}

async function validateArtifacts(previous = null) {
  const results = await readJson('src/resultsSnapshot.json')
  assert.equal(results.meta?.schemaVersion, 1, 'resultsSnapshot.json must carry meta.schemaVersion === 1')
  assert.ok(Array.isArray(results.meta?.coverage) && results.meta.coverage.length > 0, 'resultsSnapshot.json meta.coverage missing')
  assert.ok(results.asOf, 'resultsSnapshot.json asOf missing')

  const curResults = summarizeResults(results)
  for (const [key, entry] of Object.entries(curResults)) {
    const [teamKey, year] = key.split(':')
    const rows = results.seasons[teamKey][year].rows
    const ids = rows.map((row) => row[0])
    assert.equal(new Set(ids).size, ids.length, `Duplicate game ID in resultsSnapshot.json for ${key}`)
    if (previous?.results?.[key]) {
      assert.ok(
        entry.gameCount >= previous.results[key].gameCount,
        `Coverage regression in ${key}: ${previous.results[key].gameCount} -> ${entry.gameCount}`,
      )
    }
  }

  const impactSummaries = {}
  for (const year of [2025, 2026]) {
    const impact = await readJson(`src/impact${year}.json`)
    assert.equal(impact.meta?.schemaVersion, 1, `impact${year}.json must carry meta.schemaVersion === 1`)
    assert.ok(Object.keys(impact.games ?? {}).length > 0, `impact${year}.json has no games`)
    const summary = summarizeImpact(impact, year)
    Object.assign(impactSummaries, summary)
    const key = `bears:${year}:impact`
    if (previous?.impact?.[key]) {
      assert.ok(
        summary[key].gameCount >= previous.impact[key].gameCount,
        `Coverage regression in ${key}: ${previous.impact[key].gameCount} -> ${summary[key].gameCount}`,
      )
    }

    // Verify unambiguous matching against resultsSnapshot Bears rows by week/score.
    const bearsRows = results.seasons?.bears?.[year]?.rows ?? []
    const maxResultWeek = bearsRows.reduce((max, row) => Math.max(max, Number(row[8]?.week ?? 0)), 0)
    const aheadWeeks = []
    for (const [week, game] of Object.entries(impact.games)) {
      if (maxResultWeek && Number(week) > maxResultWeek) {
        aheadWeeks.push(week)
        continue
      }
      const matches = bearsRows.filter((row) =>
        String(row[8]?.week) === String(week) &&
        Number(row[4]) === Number(game.scored) &&
        Number(row[5]) === Number(game.allowed),
      )
      assert.equal(matches.length, 1, `impact${year}.json week ${week} matched ${matches.length} Bears schedule rows`)
    }
    if (aheadWeeks.length) {
      console.warn(`  Note: impact${year}.json covers week(s) ${aheadWeeks.join(', ')} ahead of resultsSnapshot.json (through Wk ${maxResultWeek}).`)
    }
  }

  return { results: curResults, impact: impactSummaries }
}

function printSummary(before, after) {
  console.log('\nSnapshot coverage summary:')
  const mergedBefore = before ? { ...before.results, ...before.impact } : {}
  const mergedAfter = { ...after.results, ...after.impact }
  for (const [key, cur] of Object.entries(mergedAfter)) {
    const prev = mergedBefore[key]
    const week = cur.latestWeek != null ? ` (Wk ${cur.latestWeek})` : ''
    const latest = cur.latestDate ? `${cur.latestDate}${week}` : 'none'
    if (!prev) console.log(`  ${key}: ${cur.gameCount} games · through ${latest}`)
    else console.log(`  ${key}: ${prev.gameCount} -> ${cur.gameCount} games · through ${latest}`)
  }
}

if (validateOnly) {
  const after = await validateArtifacts()
  printSummary(null, after)
  console.log('\nSnapshot validation passed.')
  process.exit(0)
}

const backupDir = await mkdtemp(path.join(tmpdir(), 'chicago-sports-snapshots-'))
const backedUp = []
let before = null
try {
  before = await validateArtifacts().catch(() => null)
  for (const relPath of ALLOWLIST) {
    const src = path.join(root, relPath)
    const dst = path.join(backupDir, relPath.replaceAll('/', '__'))
    try {
      await copyFile(src, dst)
      backedUp.push([src, dst])
    } catch {
      /* file may not exist yet */
    }
  }

  for (const script of PIPELINE) {
    console.log(`\n→ Running ${script}`)
    execFileSync(process.execPath, [path.join(root, script)], { cwd: root, stdio: 'inherit' })
  }

  const after = await validateArtifacts(before)
  printSummary(before, after)
  console.log('\nAll snapshots refreshed and validated.')
} catch (error) {
  console.error('\nSnapshot refresh failed — restoring previous checked-in files:', error.message)
  for (const [src, dst] of backedUp) {
    await copyFile(dst, src)
  }
  process.exitCode = 1
} finally {
  await rm(backupDir, { recursive: true, force: true })
}
