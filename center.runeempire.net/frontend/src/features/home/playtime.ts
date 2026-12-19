/** A day's seconds as whole minutes; a day with any play counts as at least one. */
export function playedMinutes(seconds: number) {
  return seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0
}

/** "1 ó 30 p", "2 ó", "45 p". */
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} p`
  return rest ? `${hours} ó ${rest} p` : `${hours} ó`
}
