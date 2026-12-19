/** A share in whole percent ("25%"); something that is there never reads 0%. */
export function percentOf(count: number, total: number) {
  const percent = Math.round((count / total) * 100)
  return count > 0 && percent === 0 ? '<1%' : `${percent}%`
}
