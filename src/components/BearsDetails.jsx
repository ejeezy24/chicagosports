import { BearsEfficiency } from './BearsEfficiency.jsx'
import { BearsSchedule } from './BearsSchedule.jsx'

export default function BearsDetails({ games, season, onGame }) {
  return <>
    <BearsSchedule games={games} season={season} onGame={onGame} />
    <BearsEfficiency games={games} />
  </>
}
