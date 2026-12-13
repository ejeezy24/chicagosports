import { useId } from 'react'
import '../coach-field.css'

const COLORS = {
  CHI: ['#0b2041', '#ff782e'],
  GB: ['#133c36', '#ffcc44'],
  MIN: ['#492b78', '#ffcb45'],
  DET: ['#005b91', '#c3dded'],
}

const tenYards = Array.from({ length: 9 }, (_, i) => (i + 2) * 100)
const yardLines = Array.from({ length: 21 }, (_, i) => 100 + i * 50)
const clamp = x => Math.min(1176, Math.max(24, x))
const path = pts => 'M' + pts.map(p => p.join(' ')).join(' L')
const offset = ([x, y], dx, dy) => [clamp(x + dx), y + dy]

function EndZone({ code, right, dim }) {
  const [color, trim] = COLORS[code]
  return <g transform={right ? 'translate(1100 0)' : undefined}>
    <rect width="100" height="540" fill={color} />
    <path d="M6 0V540M94 0V540" stroke={trim} strokeWidth="6" />
    <g transform={`translate(50 270) rotate(${right ? 90 : -90})`} opacity={dim ? 0.3 : 1}>
      <path d="M-234 0h22M212 0h22M-224 -11v22M224 -11v22" stroke={trim} strokeWidth="5" />
      <text y="23" textAnchor="middle" className="cf-zone-label" fill="white" stroke={trim}
        strokeWidth="3" paintOrder="stroke" textLength={right ? code.length * 64 : 350} lengthAdjust="spacingAndGlyphs">
        {right ? code : 'CHICAGO'}
      </text>
    </g>
  </g>
}

function Turf({ opponent, id, position, kickAt }) {
  return <>
    <defs>
      <linearGradient id={id + '-grass'} x1="0" x2="0" y2="1">
        <stop stopColor="#125043" /><stop offset=".48" stopColor="#227950" /><stop offset="1" stopColor="#10533e" />
      </linearGradient>
      <pattern id={id + '-grain'} patternUnits="userSpaceOnUse" width="7" height="7">
        <path d="M1 0v2m4 1v2m-3 1v1" stroke="#fff" strokeOpacity=".09" />
        <path d="M3 1v1m-2 1v2m5 1v1" stroke="#001c18" strokeOpacity=".15" />
      </pattern>
      <pattern id={id + '-hash'} patternUnits="userSpaceOnUse" width="50" height="540">
        {[10, 20, 30, 40].map(x => <path key={x} transform={`translate(${x} 0)`}
          d="M0 15v12M0 232v14M0 294v14M0 513v12" stroke="white" strokeOpacity=".65" strokeWidth="1.8" />)}
      </pattern>
    </defs>
    <rect width="1200" height="540" fill={`url(#${id}-grass)`} />
    {tenYards.map(x => <rect key={x} x={x} width="50" height="540" fill="#78c271" opacity=".13" />)}
    <rect x="100" width="50" height="540" fill="#78c271" opacity=".13" />
    <EndZone code="CHI" dim={position < 185 || kickAt === 'CHI'} />
    <EndZone code={opponent} right dim={position > 1015 || kickAt === opponent} />
    <rect width="1200" height="540" fill={`url(#${id}-grain)`} />
    <rect x="100" width="1000" height="540" fill={`url(#${id}-hash)`} />
    <g stroke="#fff">
      {yardLines.map(x => <path key={x} d={`M${x} 0V540`} strokeWidth={x % 100 ? 1.5 : 2.5}
        opacity={x === 100 || x === 1100 ? .94 : x % 100 ? .24 : .5} />)}
      <path d="M0 3H1200M0 537H1200" strokeWidth="6" opacity=".9" />
    </g>
    {tenYards.map(x => <g key={x} fill="#fff" opacity=".75">
      {[0, 180].map(angle => <g key={angle} transform={`translate(${x} 270) rotate(${angle})`}>
        <text className="cf-yard" y="207" textAnchor="middle">{Math.min(x - 100, 1100 - x) / 10}</text>
        {x !== 600 && <path d="M29 188l9 5-9 5z" transform={`scale(${(x > 600) === !angle ? 1 : -1} 1)`} />}
      </g>)}
    </g>)}
    <g transform="translate(600 270)" opacity=".22" fill="white">
      <path d="M-73 -19h146v6H-73zm0 32h146v6H-73z" />
      {[-48, -16, 16, 48].map(x => <path key={x} transform={`translate(${x} 0)`} d="M0-11 3-4 10-6 5 0 10 6 3 4 0 11-3 4-10 6-5 0-10-6-3-4z" />)}
    </g>
  </>
}

// All geometry is in the offense's direction, ten units per yard. Only the
// play layer mirrors on a change of possession. The turf and end zones stay put.
function formation(x, offense, defense) {
  const kick = offense === 'punt' || offense === 'fieldgoal'
  const depth = Math.min(1, (1172 - x) / 172)
  const set = (dx, y) => [clamp(x + dx), y]
  const back = (dx, y) => set(dx * depth, y)
  return {
    O: {
      LT: set(-18, 204), LG: set(-18, 237), C: set(-18, 270), RG: set(-18, 303), RT: set(-18, 336),
      QB: set(kick ? -112 : -62, 270), RB: set(kick ? -70 : -69, 316),
      TE: set(-24, 377), X: set(-25, 54), Y: set(-48, 135), Z: set(-25, 485),
    },
    D: {
      LE: set(19, 206), DT: set(19, 249), NT: set(19, 291), RE: set(19, 334),
      W: back(64, 163), M: back(defense === 'blitz' ? 50 : 81, 270), S: back(64, 377),
      CB1: back(48, 69), CB2: back(48, 471), FS: back(169, 204), SS: back(170, 336),
    },
  }
}

function routesFor(x, call) {
  const p = (dx, y) => [clamp(x + dx), y]
  const fly = [p(280, 54)]
  const slant = [p(62, 54), p(178, 160)]
  switch (call) {
    case 'outside': return { RB: [p(-48, 400), p(37, 431), p(163, 431)], TE: [p(78, 395)], Z: [p(116, 485)] }
    case 'slants': return { X: slant, Y: [p(34, 135), p(137, 222)], Z: [p(58, 485), p(161, 381)] }
    case 'screen': return { RB: [p(-60, 424), p(78, 429)], RT: [p(-7, 386), p(45, 402)], Z: [p(105, 485)] }
    case 'playaction': return { TE: [p(92, 377), p(209, 257)], RB: [p(-30, 282), p(55, 278)], X: fly }
    case 'deep': return { X: fly, Y: [p(112, 135), p(239, 238)], Z: [p(292, 485)] }
    case 'punt': case 'fieldgoal': return { QB: [[call === 'punt' ? Math.min(1115, x + 440) : 1180, 270]] }
    case 'spike': return { QB: [p(-45, 300)] }
    case 'kneel': return { QB: [p(-82, 289)] }
    case 'run': return { M: [p(-45, 270)], W: [p(-25, 185)], S: [p(-36, 344)] }
    case 'blitz': return { M: [p(-58, 270)], W: [p(-38, 171), p(-88, 235)], RE: [p(-41, 368), p(-86, 303)] }
    case 'man': return { CB1: [p(9, 54)], W: [p(-15, 135)], S: [p(7, 377)], CB2: [p(9, 485)] }
    case 'zone': return { M: [p(165, 270)], W: [p(137, 105)], S: [p(137, 435)] }
    case 'deepzone': return { FS: [p(278, 153)], SS: [p(278, 387)], M: [p(166, 270)] }
    case 'spy': return { M: [p(40, 270)], FS: [p(178, 117)], SS: [p(178, 423)] }
    case 'inside': return { RB: [p(-45, 271), p(137, 270)], LG: [p(47, 198)], RG: [p(50, 342)] }
    default: return {}
  }
}

function Routes({ players, routes, id, call }) {
  const colors = ['#ffc247', '#abfaff']
  return <g className="cf-play">
    <defs>
      {colors.map((color, i) => <marker key={color} id={id + '-arrow' + i} orient="auto" markerUnits="userSpaceOnUse"
        refX="16" refY="10" markerWidth="20" markerHeight="20">
        <path d="M0 0 20 10 0 20 5 10Z" fill={color} />
      </marker>)}
    </defs>
    {Object.entries(routes).map(([role, points], index) => {
      if (!players[role]) return null
      const d = path([players[role], ...points])
      const color = index ? 1 : 0
      return <g key={role}>
        {['zone', 'deepzone'].includes(call) && <ellipse cx={points.at(-1)[0]} cy={points.at(-1)[1]}
          rx="67" ry="58" fill={colors[color]} fillOpacity=".16" stroke={colors[color]} strokeDasharray="6 6" strokeWidth="2" />}
        <path d={d} fill="none" stroke="#0a293c" strokeOpacity=".7" strokeWidth={index ? 7 : 10} />
        <path d={d} fill="none" stroke={colors[color]} strokeWidth={index ? 4 : 6} strokeLinejoin="round"
          markerEnd={`url(#${id}-arrow${color})`} />
      </g>
    })}
  </g>
}

// The snap, drop, release, flight, catch and tackle share one clock, so an
// intercepted throw and a completed pass meet different players at the catch.
function movement(start, snap, release, flight, catchAt, end) {
  const move = ([x, y]) => `translate(${x}px, ${y}px)`
  if (!snap) return { transform: move(start) }
  return {
    '--cf-start': move(start), '--cf-snap': move(snap), '--cf-release': move(release),
    '--cf-flight': move(flight), '--cf-catch': move(catchAt), '--cf-end': move(end), transform: move(end),
  }
}

const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

function playMotion(replay, x, O, D) {
  const { type, offense, yards, defense } = replay
  const kick = ['fieldgoal', 'punt'].includes(type)
  const thrown = ['pass', 'incomplete', 'interception'].includes(type) ||
    (type === 'fumble' && ['screen', 'slants', 'deep', 'playaction'].includes(offense))
  const target = { slants: 'X', deep: 'X', screen: 'RB', playaction: 'TE' }[offense] ?? 'RB'
  const plans = routesFor(x, offense)
  const lane = plans[target]?.at(-1) ?? [x + 70, 270]
  const stopped = ['sack', 'kneel', 'spike'].includes(type)
  const miss = type === 'incomplete'
  const finish = [clamp(type === 'fieldgoal' ? 1174 : miss ? lane[0] : x + yards * 10), kick || stopped ? 270 : lane[1]]
  if (type === 'fieldgoal' && (replay.points === 0 || /miss/i.test(replay.text))) finish[1] = 193
  const pullback = offset(O.QB, thrown || type === 'sack' ? -22 : 0, 0)
  const carrier = stopped || kick ? 'QB' : target
  const snap = O.QB
  const release = thrown || stopped || kick ? pullback : offset(snap, 13, 20)
  const contact = thrown && !miss ? offset(finish, -Math.min(45, Math.max(0, yards * 3)), 0) : finish
  const flight = between(release, contact, .5)
  if (kick || thrown) flight[1] -= kick ? 64 : 26
  else if (offense === 'outside') flight[1] = 419
  const touch = kick ? between(flight, finish, .62) : thrown ? contact : between(flight, finish, .65)
  const ballEnd = miss ? offset(finish, 27, -20) : type === 'fumble' ? offset(finish, 0, 28) : finish
  const result = { ball: movement([x, 270], snap, release, flight, touch, ballEnd) }
  for (const [role, start] of Object.entries(O)) {
    if (role === 'QB') {
      const end = stopped ? finish : pullback
      result[role] = movement(start, start, pullback, between(pullback, end, .25), between(pullback, end, .75), end)
    } else if (role === carrier && !thrown) {
      result[role] = movement(start, start, release, flight, touch, finish)
    } else {
      const route = plans[role]
      const receive = role === carrier
      const end = receive ? finish : route?.at(-1) ?? offset(start, ['X', 'Y', 'Z', 'TE'].includes(role) ? 152 : 9, 0)
      const cut = route?.length > 1 && (!receive || route[0][0] < finish[0]) ? route[0] : between(start, end, .45)
      const catchAt = receive ? contact : between(cut, end, .73)
      result[role] = movement(start, between(start, cut, .16), cut, between(cut, catchAt, .55), catchAt, end)
    }
  }
  const blitz = routesFor(x, defense)
  const pursuit = finish[1] < 210 ? ['CB1', 'FS'] : finish[1] > 330 ? ['CB2', 'SS'] : ['M', 'DT']
  for (const [role, start] of Object.entries(D)) {
    const chase = pursuit.indexOf(role)
    const stop = type === 'interception' && chase === 0
    const rush = ['LE', 'DT', 'NT', 'RE'].includes(role)
    const route = blitz[role]?.at(-1)
    const end = chase >= 0 && !kick
      ? stop ? finish : offset(finish, chase ? -9 : 18, chase ? 23 : -17)
      : route ?? offset(start, rush ? -8 : 36, 0)
    const cut = route && chase < 0 ? route : between(start, end, .36)
    const meet = stop ? contact : between(cut, end, .58)
    result[role] = movement(start, between(start, cut, .18), cut, between(cut, meet, .45), meet, end)
  }
  return { result, ballEnd, airborne: thrown || kick }
}

function Players({ players, club, reverse, motion, kick }) {
  const home = club === 'CHI'
  const [ink, trim] = COLORS[club]
  return <g fill={home ? ink : 'white'} stroke={home ? trim : ink} strokeWidth="3">
    {Object.entries(players).map(([role, pos]) => <g key={role} className="cf-token" style={motion?.[role] ?? movement(pos)}>
      <circle cy="3" r="15.5" fill="#03121e" opacity=".5" stroke="none" />
      <circle r="14" />
      <text transform={reverse ? 'scale(-1 1)' : undefined} textAnchor="middle" y="4.8"
        fill={home ? 'white' : ink} stroke="none" className="cf-position">
        {role === 'QB' && kick ? 'K' : role.replace(/\d$/, '')}
      </text>
    </g>)}
  </g>
}

export function CoachField({ game, call, replay }) {
  const id = useId()
  const { possession, ball, distance } = replay ?? game
  const reverse = possession !== 'CHI'
  const x = 100 + ball * 10
  const first = Math.min(1100, x + distance * 10)
  const offense = replay?.offense ?? (reverse ? null : call)
  const defense = replay?.defense ?? (reverse ? call : null)
  const kickAt = offense === 'fieldgoal' ? reverse ? 'CHI' : game.opponent : null
  const { O, D } = formation(x, offense, defense)
  const motion = replay && playMotion(replay, x, O, D)
  const label = `${possession} moving ${reverse ? 'left' : 'right'} from ${ball <= 50 ? 'their own ' + ball : 'the opposing ' + (100 - ball)}. ${replay?.text ?? ''}`

  return <svg className="coach-field" viewBox="0 0 1200 540" role="img" aria-label={label} data-snap={!!replay}>
    <Turf opponent={game.opponent} id={id} position={reverse ? 1200 - x : x} kickAt={kickAt} />
    <g transform={reverse ? 'translate(1200 0) scale(-1 1)' : undefined}>
      {[[first, '#ffd445'], [x, '#37acff']].map(([at, color]) => (
        <g key={color} transform={`translate(${at} 0)`} fill={color}>
          <path d="M0 0V540" stroke="#002345" opacity=".65" strokeWidth="8" />
          <path d="M0 0V540" stroke={color} strokeWidth="5" />
          <path d="M-12 0H12L0 16ZM-12 540H12L0 524Z" />
        </g>
      ))}
      {call && !replay && <Routes key={call} players={reverse ? D : O} routes={routesFor(x, call)} id={id} call={call} />}
      {kickAt && <path d="M1144 236h38v68h-38M1182 270h16" fill="none" stroke="#ffe44b" strokeWidth="6" />}
      <Players club={possession} players={O} motion={motion?.result} reverse={reverse} kick={['punt', 'fieldgoal'].includes(offense)} />
      <Players club={reverse ? 'CHI' : game.opponent} players={D} motion={motion?.result} reverse={reverse} />
      {motion && <circle className="cf-impact" cx={motion.ballEnd[0]} cy={motion.ballEnd[1]} r="22" fill="none" stroke="#fff2ac" strokeWidth="3" />}
      <g className="cf-token" style={motion?.result.ball ?? movement([x, 270])}>
        <g className={motion?.airborne ? 'cf-flight' : undefined}>
          <g transform="rotate(-30)">
            <path d="M-13 0Q0-15 13 0Q0 15-13 0Z" fill="#a04113" stroke="#ffedac" strokeWidth="2.5" />
            <path d="M-6 0H6M-3-2V2M0-2V2M3-2V2" stroke="white" strokeWidth="1.5" />
          </g>
        </g>
      </g>
    </g>
  </svg>
}
