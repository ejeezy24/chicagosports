# Chicago Sports

Schedules, scores, rosters, and stats for all five Chicago pro clubs — Cubs,
White Sox, Bears, Bulls, Blackhawks — with a season picker that goes back
decades.

- **Chicago Tonight** is the front door for new visitors (returning visitors
  reopen their last chosen club, and deep links always win). Every game card
  links to the shared shareable game view in **Schedule**.
- **Overview** explores expected wins, scoring trends, recent results, a
  **Next up** preview link, and home, away, neutral and close-game splits.
  Select a point on the season chart with the mouse or use the arrow keys and
  Enter to visit that game in Schedule.
- **Schedule & scores** — every game for the chosen season with results, scores,
  venue, broadcast, and a running record. Switch between preseason, regular season and postseason.
- **Boxscores** — expand any played game for the line score by inning, quarter or
  period, both teams' statistics side by side, and the attendance footer.
- **Roster** — players grouped by position with number, height, weight, age,
  college, and birthplace, plus a filter box.
- **Player stats** offers a searchable player card, selectable game logs, team
  leaderboards, animated head-to-head radar charts and sortable season tables.
  Choose a name, a leaderboard row or a roster card to focus a player.
- **Team stats** compares scoring and division performance with the league
  or conference. It shows median values and shared ranks when the standings
  supply the comparison data. The Advanced stats button opens the full feed.
- **Standings** — the club's division table for that season, with the Chicago
  team highlighted.

Choose a team and season in the header. Primary club views are **Overview**,
**Schedule** (Games / Heatmap), **Players** (Stats / Roster), and **Standings**.
To go further back, open **Club details** and enable older seasons. **More**
lists **Team stats**, **Playoff race**, **Team news**, **Game finder**,
**Rivalries**, **Showdown**, **Chicago archive**, and **Coach sim** (Bears).
Existing `?tab=` deep links keep working. The city scoreboard appears below
non-Tonight panels. Times use Chicago time.

Each club, season and panel has a shareable URL such as
`?team=cubs&season=2016&tab=overview`. Links with game IDs open the schedule.

## Analytics

The overview uses completed regular-season games with both scores. Season
performance measures wins minus losses against a Pythagorean estimate based
on scoring totals through the same game. For a scoring total F, opposing
total A and exponent k, expected wins equal games played times
`F^k / (F^k + A^k)`. A scoreless sample gets a neutral .500 estimate.
These describe the games played so far. The model uses fixed exponents
and does not adjust for schedule difficulty or injuries.

| League | Exponent and background | Close-game margin |
| --- | --- | --- |
| MLB | [1.83](https://www.mlb.com/glossary/advanced-stats/pythagorean-winning-percentage) | 1 run |
| NFL | [2.37](https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2025.1638446/full) | Up to 8 points |
| NBA | [14](https://www.statitudes.com/p/pythagoras-of-the-hardwood) | Up to 5 points |
| NHL | [2](https://hockeyanalytics.com/Research_files/Win_Probabilities.pdf#page=7) | 1 goal |

Ties receive half a win for win rate. NHL records separate overtime losses
where applicable, and win rate counts those as losses. Venue splits exclude
neutral games from both home and away.

`node scripts/snapshot-results.mjs` regenerates the bundled fallback for the
current and previous season in each league. It records the capture date and
source URLs in `src/resultsSnapshot.json`. The overview uses these results
during initial loading or an outage. A successful response, including an
empty schedule, takes precedence. Older seasons outside reliable schedule
coverage lead to the archive.

## Bears analytics and Coach sim

The Bears overview charts weekly point margins and lets you isolate NFC North
games. Compare Chicago and its opponents by game or season using
[ESPN box scores](https://www.espn.com/nfl/team/schedule/_/name/chi/chicago-bears).
Conversion rates use total attempts, and yards per play uses total offensive
plays. Quarter scoring includes overtime when played.

The passing charts pair [NFL Next Gen Stats](https://github.com/nflverse/nflverse-data/releases/tag/nextgen_stats)
with [nflfastR play-by-play](https://github.com/nflverse/nflverse-data/releases/tag/pbp).
Both come from [nflverse](https://github.com/nflverse/nflverse-data) under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), filtered to Chicago.
Only [qualifying passers](https://nflreadr.nflverse.com/reference/load_nextgen_stats.html)
appear. Throw locations use air yards and left, middle or right. Spikes and
throws missing either coordinate stay off the chart. Use the play button to step
through a game or select **Zones** to see expected points added per throw.
The bars in QB tracking also select games by click or arrow key.

The December 26, 2026 snapshots cover all 17 regular-season games in 2025
and 15 through Week 16 of 2026, with 1,059 charted throws. When newer
completed games appear on the live schedule, the app automatically fetches
their box scores and nflverse analytics (`/api/nfl-bears-analytics`) so charts
stay current without waiting for a snapshot refresh. Refresh the checked-in
snapshots anytime with:

```bash
npm run snapshots          # refresh and validate all snapshots with rollback
npm run snapshots:validate # validate checked-in snapshot metadata and coverage
npm test
```

For Player stats, the weekly [nflverse player data](https://github.com/nflverse/nflverse-data/releases/tag/stats_player)
feeds the live Bears season and the saved 2025 and 2026 backups. The server
sums only Chicago regular-season rows and counts games with a recorded stat
line. This keeps other teams’ production out of the totals for traded players.
The two saved seasons also include a [Next Gen Stats](https://github.com/nflverse/nflverse-data/releases/tag/nextgen_stats)
comparison for passers, rushers and receivers with tracking coverage. The chart
joins by season, player ID and week. It shows actual and expected completion
rates, rushing yards or yards after catch per reception. Missing weeks are
omitted from that panel. Coverage and eligibility vary by player.

The other clubs use MLB StatsAPI, NHL game logs and ESPN NBA game logs.
The game log average covers the selected metric and game window. Season
tables remain visible when game logs are unavailable, with team ranks in the
chart area. The comparison uses a separate scale for each metric, from zero
to the team's highest value. It describes production, without adjusting for
playing time or ranking the players' overall ability.

Open **Coach sim** at `?team=bears&tab=coach` to face Green Bay, Detroit or
Minnesota. Erase a three-point deficit or protect a four-point lead in two
minutes, or play four three-minute quarters. Preview routes, call both sides,
manage timeouts and review each snap. The play call chart compares each
team’s run and pass mix by down and tracks defensive looks. The clock advances on snaps. Touchdowns
include an automatic extra point. A tie starts one two-minute sudden-death
period and can stand if nobody scores. Games are fictional and resume in the
same browser tab.

## Stadiums

Open **Club details** and hover or focus the stadium name for a rotating
USGS aerial, venue facts and history. Escape closes the card. Reduced motion
keeps the image still. The same venue cards appear on home games in the
schedule. The aerials live in `src/assets/venues/`, and `src/venues.js`
maps previous stadium names to the same buildings.

The club banners use [credited photographs](docs/venues.md) and AI-generated
illustrations of [Soldier Field](docs/bears-art.md) and
[Wrigley Field](docs/hero-art.md). Team marks in `public/clubs/`
come from ESPN's team profile feeds. The interface uses locally bundled
Inter and Barlow Condensed fonts.

## Running it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # data, analytics and season logic
npm run test:browser  # Chrome integration tests
npm run lint
npm run build
```

## Where the data comes from

ESPN's public (undocumented, unauthenticated) endpoints:

| What | Endpoint |
| --- | --- |
| Team profile, record, next game | `site.api.espn.com/apis/site/v2/sports/{sport}/{league}/teams/{id}` |
| Schedule | `…/teams/{id}/schedule?season={year}&seasontype={1,2,3}` |
| Roster | `…/teams/{id}/roster?season={year}` |
| Team statistics | `sports.core.api.espn.com/v2/sports/{sport}/leagues/{league}/seasons/{year}/types/2/teams/{id}/statistics` |
| Boxscore | `…/{sport}/{league}/summary?event={gameId}` |
| Current NBA player stats and NHL fallback | `site.web.api.espn.com/apis/common/v3/sports/{sport}/{league}/teams/{id}/roster?season={year}` |
| Standings | `site.api.espn.com/apis/v2/sports/{sport}/{league}/standings?season={year}&level=3` |

MLB player totals use the full-season roster with hydrated regular-season
statistics. For players who changed clubs, the app prefers the Chicago split.
Current roster biographies still come from ESPN.

No API key, no account, no rate-limit paperwork — but also no service
guarantees. These are the endpoints ESPN's own site uses, and they can change
shape without notice, so `src/espn.js` reads every payload defensively and each
panel degrades to a message rather than a blank screen. Panels also sit behind
an error boundary, so a field that has always been an object arriving as `null`
takes out one panel instead of the whole page.

### Requests go through a same-origin proxy

The browser never calls ESPN directly, which keeps CORS out of the picture:

- `vite.config.js` proxies `/espn`, `/espnweb`, and `/espncore` in `dev` and `preview`.
- `vercel.json` does the same with rewrites for a deployed build and enforces `connect-src 'self'`.

Deploying somewhere other than Vercel? Port the rewrites in `vercel.json`
to that host so all supported feeds stay same-origin.

## Season numbering

MLB and NFL seasons are identified by a single year. NBA and NHL seasons are
keyed by the **ending** year — ESPN's `2024` is the 2023-24 season — so the UI
labels those `2023-24` while sending `2024`. `src/seasons.js` also works out
which season is "current" per league, since their calendars don't line up.

The dropdown starts at each league's modern era by default; tick **Show seasons
back to …** to reach the older ones. Coverage thins out the further back you go
and varies by league — that's the archive, not a bug in the app.

### Past seasons

Schedules, scores, boxscores, team stats and standings all go back as far as the
dropdown allows. Rosters are the exception, because **ESPN does not serve
historical rosters at all**: its site endpoint answers `200` with an empty
athlete list for any past season, and its other two return the *current* squad
whatever year you ask for — the season segment is decorative. Asking for the
2015 Bulls gets you today's Bulls.

So each sport gets its history from whoever actually publishes it:

| League | Past rosters | Past player stats |
| --- | --- | --- |
| MLB | `statsapi.mlb.com` | same |
| NHL | `api-web.nhle.com` | same (`club-stats`) |
| NFL | nflverse, via `api/nfl-roster` (1920–present) | nflverse, via `api/nfl-player-stats` (1999–present) |
| NBA | NBA Stats `commonteamroster` | NBA Stats `playercareerstats`, indexed by that roster |

Ages are computed for the season being viewed; the sources carry only a
player's age today, which on a 2015 roster is a decade out.

NBA Stats is called from a serverless function because its feeds require
NBA.com request headers and do not permit browser CORS. The app requests the
selected Bulls season directly; it never substitutes the current roster.

Historical panels include a link to the matching Sports Reference team-season
page for a human cross-check. Sports Reference is not scraped or used as the
app's data backend; its published data-use policy explicitly asks sites and
tools not to be built from scraped Sports Reference data without permission.

### Why historical feeds need serverless functions

`api/nfl-roster.js` and `api/nfl-player-stats.js` handle nflverse GitHub release
assets, which redirect to a signed URL on a host that sends no CORS headers.
The browser cannot follow that, and a Vercel rewrite hands the 302 back rather
than following it either. The functions follow the redirect, filter to Chicago,
drop unused columns, and cache the result at the edge for a day.

`api/nba-history.js` sends the browser-like headers NBA Stats requires, trims
its result-set rows into plain objects, and applies the same historical cache.

`vite dev` knows nothing about `api/`, so `vite.config.js` runs the very same
handler as dev middleware. Two implementations of one endpoint is how this broke
the first time round.

## Layout

```
src/
  api.js         fetch client — same-origin proxy, direct fallback, request cache
  espn.js        normalizers for the payload shapes (they vary by league and era)
  teams.js       the five clubs: ESPN ids, colours, venues, season ranges
  players.js     rosters and player stats, normalised from MLB, NBA, NHL and nflverse
  references.js  human-facing Sports Reference season links (never scraped)
  urlState.js    query-string state: parse, resolve, serialise (pure)
  useUrlSync.js  writes the URL, listens for back/forward
  useLivePoll.js polls while a game is live and the tab is visible
  venues.js      the four buildings and their history
  assets/venues/ USGS aerials, one per building, bundled at build time
  seasons.js     season numbering, current-season logic, dropdown options
  format.js      dates and times, all in America/Chicago
  useAsync.js    loading / error / data hook
  components/    TeamPicker, Schedule, Boxscore, Roster, TeamStats, Standings,
                 Venue, ui
test/
  normalize.test.mjs
```

## A note on performance

Two plausible-sounding bottlenecks turned out not to be, which is worth
recording so nobody optimises them again:

- **The payload sizes are a red herring.** The schedule is 2.5 MB of JSON, but
  it is gzipped to **87 kB** on the wire, and compression survives the proxy.
- **The normalizers are not the cost either.** Turning that 2.5 MB into game
  rows takes **0.9 ms**; the whole-game boxscore takes 0.4 ms.

The real cost was `Intl.DateTimeFormat` construction. `isSameDay` and `monthKey`
each built a formatter per call and are called once per game row — about 495
constructions per schedule render at ~0.11 ms each. Reusing module-level
formatters, as the other functions already did, took those two from **38.5 ms
and 19.9 ms to 1.2 ms and 0.5 ms**, and a schedule tab switch from **470 ms to a
210 ms median**. Game rows are memoised too, so a live refresh re-renders the one
game that changed rather than all 165.

Measure before changing anything here.

Unofficial, and unaffiliated with ESPN or any club.

## The fan features

- **Chicago Tonight** combines the five clubs in Today, Tomorrow and Friday–Sunday
  weekend views. Each day is fetched separately because ESPN’s MLB scoreboard
  rejects date ranges. Crosstown games appear once, from the home club’s view.
  Unavailable leagues are identified instead of being reported as idle.
- **Schedule filters** combine opponent, home/away/neutral site, weekday/weekend,
  and upcoming/completed status. **Export to calendar** downloads the filtered
  games as an `.ics` file; individual games also have calendar buttons. These are
  one-time downloads, not subscriptions. Unknown times and postponed/cancelled
  games are omitted, and no guessed end time is added.
- **Heatmap** displays the selected season as keyboard-accessible outcome tiles,
  grouped by month. Select a tile to open its game, boxscore and ticket controls.
- **Rivalries** shows regular-season head-to-head records, scoring differential,
  biggest win and next matchup. The baseball clubs default to the Crosstown series.
- **Showdown** compares two regular seasons at the same number of completed,
  scored games. A slider updates records, scoring, home/away splits and the
  cumulative-win chart. Player leaders use full-season figures and are labeled
  separately. Unsupported historical leaders are withheld. Hockey W–L records
  include overtime and shootout losses; they are not standings-points records.
- **Bears win probability** on Overview reads the 2025 and 2026 regular-season
  nflverse play-by-play snapshots. Run `node scripts/snapshot-impact.mjs` to
  refresh both seasons. A game must match the schedule by week, opponent,
  Chicago date and final score. The chart uses the model without betting lines.
- **Betting odds** use the next scheduled game's ESPN summary. On Schedule,
  expand a pregame preview and open Betting odds. Prices refresh once a minute
  while visible. Opening and latest markets depend on the provider's coverage.
- **Final margins** in Team stats compares the share of completed games at or
  above a selected margin. Both clubs use the active comparison range.
- **Schedule** lets fans save and edit tickets for individual games. Tickets and
  preferences stay on the device under `cs.fan.v1` in localStorage.
- **Spoiler-free mode** persists on the device and hides scores, team-card records,
  heatmap colors, ticket memories, aggregate results, standings and statistics.
  Each game or aggregate panel can be explicitly revealed. Enabling the mode
  again clears prior reveals; reveals do not survive a page reload.

Views support links like `?tab=tonight` and `?team=cubs&season=2016&tab=heatmap`. Filters and secondary
comparison selections are local to their view. The shared game view refreshes
live boxscores and wakes when an upcoming game is due to start.

Feature logic tests run with `npm test`; browser flows run with `npm run test:browser`. The
trimmed public response fixtures are in `test/`; they are not bundled into the site.
