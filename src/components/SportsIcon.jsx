const paths = {
  clubhouse: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" /></>,
  tonight: <><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8M12 17v4m-7-8 3-2 3 3 4-5 4 2" /></>,
  timemachine: <><path d="M3 11a9 9 0 1 1 3 8M3 4v7h7" /><path d="M12 7v5l3 2" /></>,
  stadiums: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
}

export function SportsIcon({ name, className, size = 18 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>{paths[name] ?? paths.clubhouse}</svg>
}
