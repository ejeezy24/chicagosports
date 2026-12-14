import { TEAMS } from './teams.js'

// Current clubs, checked 2026-12-14. ESPN supplies the active teams, names,
// colors, IDs and logo codes via /apis/site/v2/sports/{sport}/{league}/teams.
// League identifiers are matched against the following public feeds.
// MLB   statsapi.mlb.com/api/v1/teams?sportId=1&season=2026
// NBA   cdn.nba.com/static/json/staticData/scheduleLeagueV2.json
// NHL   api-web.nhle.com/v1/standings/now
// NFL   nflverse-data/releases/download/stats_player/stats_player_week_2026.csv
//
// ESPN id, ESPN code, stats code, nickname, full name, colors, MLB or NBA id.
// Store both codes so NHL/NFL requests and ESPN logos work for teams such as
// LA (Rams) and LAK (Kings). MLB uses ESPN codes for display and IDs for stats.
const directory = {
  mlb: [
    ['29', 'ARI', 'ARI', 'Diamondbacks', 'Arizona Diamondbacks', '#AA182C', '#000000', '109'],
    ['11', 'ATH', 'ATH', 'Athletics', 'Athletics', '#003831', '#EFB21E', '133'],
    ['15', 'ATL', 'ATL', 'Braves', 'Atlanta Braves', '#0C2340', '#BA0C2F', '144'],
    ['1', 'BAL', 'BAL', 'Orioles', 'Baltimore Orioles', '#DF4601', '#000000', '110'],
    ['2', 'BOS', 'BOS', 'Red Sox', 'Boston Red Sox', '#0D2B56', '#BD3039', '111'],
    ['16', 'CHC', 'CHC', 'Cubs', 'Chicago Cubs', '#0E3386', '#CC3433', '112'],
    ['4', 'CHW', 'CHW', 'White Sox', 'Chicago White Sox', '#000000', '#C4CED4', '145'],
    ['17', 'CIN', 'CIN', 'Reds', 'Cincinnati Reds', '#C6011F', '#FFFFFF', '113'],
    ['5', 'CLE', 'CLE', 'Guardians', 'Cleveland Guardians', '#002B5C', '#E31937', '114'],
    ['27', 'COL', 'COL', 'Rockies', 'Colorado Rockies', '#33006F', '#000000', '115'],
    ['6', 'DET', 'DET', 'Tigers', 'Detroit Tigers', '#0A2240', '#FF4713', '116'],
    ['18', 'HOU', 'HOU', 'Astros', 'Houston Astros', '#002D62', '#EB6E1F', '117'],
    ['7', 'KC', 'KC', 'Royals', 'Kansas City Royals', '#004687', '#7AB2DD', '118'],
    ['3', 'LAA', 'LAA', 'Angels', 'Los Angeles Angels', '#BA0021', '#C4CED4', '108'],
    ['19', 'LAD', 'LAD', 'Dodgers', 'Los Angeles Dodgers', '#005A9C', '#FFFFFF', '119'],
    ['28', 'MIA', 'MIA', 'Marlins', 'Miami Marlins', '#00A3E0', '#000000', '146'],
    ['8', 'MIL', 'MIL', 'Brewers', 'Milwaukee Brewers', '#13294B', '#FFC72C', '158'],
    ['9', 'MIN', 'MIN', 'Twins', 'Minnesota Twins', '#031F40', '#E20E32', '142'],
    ['21', 'NYM', 'NYM', 'Mets', 'New York Mets', '#002D72', '#FF5910', '121'],
    ['10', 'NYY', 'NYY', 'Yankees', 'New York Yankees', '#132448', '#C4CED4', '147'],
    ['22', 'PHI', 'PHI', 'Phillies', 'Philadelphia Phillies', '#E81828', '#003278', '143'],
    ['23', 'PIT', 'PIT', 'Pirates', 'Pittsburgh Pirates', '#000000', '#FDB827', '134'],
    ['25', 'SD', 'SD', 'Padres', 'San Diego Padres', '#2F241D', '#FFC425', '135'],
    ['26', 'SF', 'SF', 'Giants', 'San Francisco Giants', '#000000', '#FD5A1E', '137'],
    ['12', 'SEA', 'SEA', 'Mariners', 'Seattle Mariners', '#005C5C', '#0C2C56', '136'],
    ['24', 'STL', 'STL', 'Cardinals', 'St. Louis Cardinals', '#BE0A14', '#001541', '138'],
    ['30', 'TB', 'TB', 'Rays', 'Tampa Bay Rays', '#092C5C', '#8FBCE6', '139'],
    ['13', 'TEX', 'TEX', 'Rangers', 'Texas Rangers', '#003278', '#C0111F', '140'],
    ['14', 'TOR', 'TOR', 'Blue Jays', 'Toronto Blue Jays', '#134A8E', '#6CACE5', '141'],
    ['20', 'WSH', 'WSH', 'Nationals', 'Washington Nationals', '#AB0003', '#11225B', '120'],
  ],
  nfl: [
    ['22', 'ARI', 'ARI', 'Cardinals', 'Arizona Cardinals', '#A40227', '#FFFFFF'],
    ['1', 'ATL', 'ATL', 'Falcons', 'Atlanta Falcons', '#A71930', '#000000'],
    ['33', 'BAL', 'BAL', 'Ravens', 'Baltimore Ravens', '#29126F', '#000000'],
    ['2', 'BUF', 'BUF', 'Bills', 'Buffalo Bills', '#00338D', '#D50A0A'],
    ['29', 'CAR', 'CAR', 'Panthers', 'Carolina Panthers', '#0085CA', '#000000'],
    ['3', 'CHI', 'CHI', 'Bears', 'Chicago Bears', '#0B1C3A', '#E64100'],
    ['4', 'CIN', 'CIN', 'Bengals', 'Cincinnati Bengals', '#FB4F14', '#000000'],
    ['5', 'CLE', 'CLE', 'Browns', 'Cleveland Browns', '#472A08', '#FF3C00'],
    ['6', 'DAL', 'DAL', 'Cowboys', 'Dallas Cowboys', '#002A5C', '#B0B7BC'],
    ['7', 'DEN', 'DEN', 'Broncos', 'Denver Broncos', '#0A2343', '#FC4C02'],
    ['8', 'DET', 'DET', 'Lions', 'Detroit Lions', '#0076B6', '#BBBBBB'],
    ['9', 'GB', 'GB', 'Packers', 'Green Bay Packers', '#204E32', '#FFB612'],
    ['34', 'HOU', 'HOU', 'Texans', 'Houston Texans', '#021018', '#EB0028'],
    ['11', 'IND', 'IND', 'Colts', 'Indianapolis Colts', '#003B75', '#FFFFFF'],
    ['30', 'JAX', 'JAX', 'Jaguars', 'Jacksonville Jaguars', '#007487', '#D7A22A'],
    ['12', 'KC', 'KC', 'Chiefs', 'Kansas City Chiefs', '#E31837', '#FFB612'],
    ['13', 'LV', 'LV', 'Raiders', 'Las Vegas Raiders', '#000000', '#A5ACAF'],
    ['24', 'LAC', 'LAC', 'Chargers', 'Los Angeles Chargers', '#0080C6', '#FFC20E'],
    ['14', 'LAR', 'LA', 'Rams', 'Los Angeles Rams', '#003594', '#FFD100'],
    ['15', 'MIA', 'MIA', 'Dolphins', 'Miami Dolphins', '#008E97', '#FC4C02'],
    ['16', 'MIN', 'MIN', 'Vikings', 'Minnesota Vikings', '#4F2683', '#FFC62F'],
    ['17', 'NE', 'NE', 'Patriots', 'New England Patriots', '#002A5C', '#C60C30'],
    ['18', 'NO', 'NO', 'Saints', 'New Orleans Saints', '#D3BC8D', '#000000'],
    ['19', 'NYG', 'NYG', 'Giants', 'New York Giants', '#003C7F', '#C9243F'],
    ['20', 'NYJ', 'NYJ', 'Jets', 'New York Jets', '#115740', '#FFFFFF'],
    ['21', 'PHI', 'PHI', 'Eagles', 'Philadelphia Eagles', '#06424D', '#000000'],
    ['23', 'PIT', 'PIT', 'Steelers', 'Pittsburgh Steelers', '#000000', '#FFB612'],
    ['25', 'SF', 'SF', '49ers', 'San Francisco 49ers', '#AA0000', '#B3995D'],
    ['26', 'SEA', 'SEA', 'Seahawks', 'Seattle Seahawks', '#002A5C', '#69BE28'],
    ['27', 'TB', 'TB', 'Buccaneers', 'Tampa Bay Buccaneers', '#BD1C36', '#3E3A35'],
    ['10', 'TEN', 'TEN', 'Titans', 'Tennessee Titans', '#4495D2', '#001532'],
    ['28', 'WSH', 'WAS', 'Commanders', 'Washington Commanders', '#5A1414', '#FFB612'],
  ],
  nba: [
    ['1', 'ATL', 'ATL', 'Hawks', 'Atlanta Hawks', '#C8102E', '#FDB927', '1610612737'],
    ['2', 'BOS', 'BOS', 'Celtics', 'Boston Celtics', '#008348', '#FFFFFF', '1610612738'],
    ['17', 'BKN', 'BKN', 'Nets', 'Brooklyn Nets', '#000000', '#FFFFFF', '1610612751'],
    ['30', 'CHA', 'CHA', 'Hornets', 'Charlotte Hornets', '#008CA8', '#1D1060', '1610612766'],
    ['4', 'CHI', 'CHI', 'Bulls', 'Chicago Bulls', '#CE1141', '#000000', '1610612741'],
    ['5', 'CLE', 'CLE', 'Cavaliers', 'Cleveland Cavaliers', '#860038', '#BC945C', '1610612739'],
    ['6', 'DAL', 'DAL', 'Mavericks', 'Dallas Mavericks', '#0064B1', '#BBC4CA', '1610612742'],
    ['7', 'DEN', 'DEN', 'Nuggets', 'Denver Nuggets', '#0E2240', '#FEC524', '1610612743'],
    ['8', 'DET', 'DET', 'Pistons', 'Detroit Pistons', '#1D428A', '#C8102E', '1610612765'],
    ['9', 'GS', 'GSW', 'Warriors', 'Golden State Warriors', '#FDB927', '#1D428A', '1610612744'],
    ['10', 'HOU', 'HOU', 'Rockets', 'Houston Rockets', '#CE0E2D', '#000000', '1610612745'],
    ['11', 'IND', 'IND', 'Pacers', 'Indiana Pacers', '#0C2340', '#FFD520', '1610612754'],
    ['12', 'LAC', 'LAC', 'Clippers', 'LA Clippers', '#12173F', '#C8102E', '1610612746'],
    ['13', 'LAL', 'LAL', 'Lakers', 'Los Angeles Lakers', '#552583', '#FDB927', '1610612747'],
    ['29', 'MEM', 'MEM', 'Grizzlies', 'Memphis Grizzlies', '#5D76A9', '#12173F', '1610612763'],
    ['14', 'MIA', 'MIA', 'Heat', 'Miami Heat', '#98002E', '#000000', '1610612748'],
    ['15', 'MIL', 'MIL', 'Bucks', 'Milwaukee Bucks', '#00471B', '#EEE1C6', '1610612749'],
    ['16', 'MIN', 'MIN', 'Timberwolves', 'Minnesota Timberwolves', '#266092', '#79BC43', '1610612750'],
    ['3', 'NO', 'NOP', 'Pelicans', 'New Orleans Pelicans', '#0A2240', '#B4975A', '1610612740'],
    ['18', 'NY', 'NYK', 'Knicks', 'New York Knicks', '#1D428A', '#F58426', '1610612752'],
    ['25', 'OKC', 'OKC', 'Thunder', 'Oklahoma City Thunder', '#007AC1', '#EF3B24', '1610612760'],
    ['19', 'ORL', 'ORL', 'Magic', 'Orlando Magic', '#0150B5', '#9CA0A3', '1610612753'],
    ['20', 'PHI', 'PHI', '76ers', 'Philadelphia 76ers', '#1D428A', '#E01234', '1610612755'],
    ['21', 'PHX', 'PHX', 'Suns', 'Phoenix Suns', '#29127A', '#E56020', '1610612756'],
    ['22', 'POR', 'POR', 'Trail Blazers', 'Portland Trail Blazers', '#E03A3E', '#000000', '1610612757'],
    ['23', 'SAC', 'SAC', 'Kings', 'Sacramento Kings', '#5A2D81', '#6A7A82', '1610612758'],
    ['24', 'SA', 'SAS', 'Spurs', 'San Antonio Spurs', '#000000', '#C4CED4', '1610612759'],
    ['28', 'TOR', 'TOR', 'Raptors', 'Toronto Raptors', '#D91244', '#000000', '1610612761'],
    ['26', 'UTAH', 'UTA', 'Jazz', 'Utah Jazz', '#4E008E', '#79A3DC', '1610612762'],
    ['27', 'WSH', 'WAS', 'Wizards', 'Washington Wizards', '#E31837', '#002B5C', '1610612764'],
  ],
  nhl: [
    ['25', 'ANA', 'ANA', 'Ducks', 'Anaheim Ducks', '#FC4C02', '#000000'],
    ['1', 'BOS', 'BOS', 'Bruins', 'Boston Bruins', '#231F20', '#FDB71A'],
    ['2', 'BUF', 'BUF', 'Sabres', 'Buffalo Sabres', '#00468B', '#FDB71A'],
    ['3', 'CGY', 'CGY', 'Flames', 'Calgary Flames', '#DD1A32', '#000000'],
    ['7', 'CAR', 'CAR', 'Hurricanes', 'Carolina Hurricanes', '#E30426', '#000000'],
    ['4', 'CHI', 'CHI', 'Blackhawks', 'Chicago Blackhawks', '#E31937', '#000000'],
    ['17', 'COL', 'COL', 'Avalanche', 'Colorado Avalanche', '#860038', '#005EA3'],
    ['29', 'CBJ', 'CBJ', 'Blue Jackets', 'Columbus Blue Jackets', '#002D62', '#E31937'],
    ['9', 'DAL', 'DAL', 'Stars', 'Dallas Stars', '#20864C', '#000000'],
    ['5', 'DET', 'DET', 'Red Wings', 'Detroit Red Wings', '#E30526', '#FFFFFF'],
    ['6', 'EDM', 'EDM', 'Oilers', 'Edmonton Oilers', '#00205B', '#FF4C00'],
    ['26', 'FLA', 'FLA', 'Panthers', 'Florida Panthers', '#E51937', '#002D62'],
    ['8', 'LA', 'LAK', 'Kings', 'Los Angeles Kings', '#121212', '#A2AAAD'],
    ['30', 'MIN', 'MIN', 'Wild', 'Minnesota Wild', '#124734', '#AE122A'],
    ['10', 'MTL', 'MTL', 'Canadiens', 'Montreal Canadiens', '#C41230', '#013A81'],
    ['27', 'NSH', 'NSH', 'Predators', 'Nashville Predators', '#FDBA31', '#002D62'],
    ['11', 'NJ', 'NJD', 'Devils', 'New Jersey Devils', '#E30B2B', '#000000'],
    ['12', 'NYI', 'NYI', 'Islanders', 'New York Islanders', '#00529B', '#F47D31'],
    ['13', 'NYR', 'NYR', 'Rangers', 'New York Rangers', '#0056AE', '#E51937'],
    ['14', 'OTT', 'OTT', 'Senators', 'Ottawa Senators', '#DD1A32', '#B79257'],
    ['15', 'PHI', 'PHI', 'Flyers', 'Philadelphia Flyers', '#FE5823', '#000000'],
    ['16', 'PIT', 'PIT', 'Penguins', 'Pittsburgh Penguins', '#000000', '#FDB71A'],
    ['18', 'SJ', 'SJS', 'Sharks', 'San Jose Sharks', '#00788A', '#070707'],
    ['124292', 'SEA', 'SEA', 'Kraken', 'Seattle Kraken', '#000D33', '#A3DCE4'],
    ['19', 'STL', 'STL', 'Blues', 'St. Louis Blues', '#0070B9', '#FDB71A'],
    ['20', 'TB', 'TBL', 'Lightning', 'Tampa Bay Lightning', '#003E7E', '#FFFFFF'],
    ['21', 'TOR', 'TOR', 'Maple Leafs', 'Toronto Maple Leafs', '#003E7E', '#FFFFFF'],
    ['129764', 'UTAH', 'UTA', 'Mammoth', 'Utah Mammoth', '#000000', '#7AB2E1'],
    ['22', 'VAN', 'VAN', 'Canucks', 'Vancouver Canucks', '#003E7E', '#008752'],
    ['37', 'VGK', 'VGK', 'Golden Knights', 'Vegas Golden Knights', '#344043', '#B4975A'],
    ['23', 'WSH', 'WSH', 'Capitals', 'Washington Capitals', '#D71830', '#0B1F41'],
    ['28', 'WPG', 'WPG', 'Jets', 'Winnipeg Jets', '#002D62', '#C41230'],
  ],
}

function makeLeague([league, rows]) {
  const local = TEAMS.filter(team => team.league === league)
  const clubs = rows.map(([espnId, espnAbbr, abbr, short, name, color, accent, leagueId]) => {
    const chicago = local.find(team => team.espnId === espnId)
    // Inherit only league conventions and the site's season picker limits.
    // A Chicago venue or identity must never appear on an opponent.
    const { sport, leagueLabel, seasonStyle, modernFrom, oldestSeason, seasonTypes } = local[0]
    return {
      league, leagueLabel, sport, seasonStyle, modernFrom, oldestSeason, seasonTypes,
      key: league + '-' + espnId,
      espnId, espnAbbr, abbr, short, name, color, accent,
      logo: `https://a.espncdn.com/i/teamlogos/${league}/500/${espnAbbr.toLowerCase()}.png`,
      ...(league === 'mlb' && { mlbId: leagueId }),
      ...(league === 'nba' && { nbaId: leagueId }),
      ...chicago,
    }
  })
  return [league, clubs.sort((a, b) => a.name.localeCompare(b.name, 'en-US'))]
}

const byLeague = Object.fromEntries(Object.entries(directory).map(makeLeague))

/** Stable selections across renders. Historical team aliases belong in the feed adapters. */
export function leagueClubs(team) {
  return byLeague[team.league] ?? []
}
