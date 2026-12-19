// Compact ESPN regular-season results for the dashboard. Source URLs are
// included in the generated file. Refresh with node scripts/snapshot-results.mjs.
import snapshot from './resultsSnapshot.json' with { type: 'json' }

export const snapshotDate = snapshot.meta?.capturedAt ?? snapshot.asOf
export const snapshotMeta = snapshot.meta ?? null

export function snapshotFor(team, season) {
  const rows = snapshot.seasons[team.key]?.[season]?.rows ?? []
  return rows.map(([id, date, rival, home, ourScore, theirScore, result, place, extra]) => {
    const [venue, venueCity] = snapshot.venues[place]
    return {
      id, date, home, ourScore, theirScore, result, venue, venueCity,
      season: Number(season), seasonType: 2, usId: team.espnId,
      opponent: { ...snapshot.opponents[rival] },
      state: 'post', completed: true, detail: 'Final', neutral: false, timeTbd: false,
      week: null, broadcast: null, note: null, record: null,
      ...extra,
    }
  })
}
