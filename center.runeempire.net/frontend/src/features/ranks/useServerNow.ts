import { useEffect, useState } from 'react'

import { useMyStats } from '@/features/home/api'

/**
 * The server's current time, refreshed every second (for countdowns and season ends). The server decides what sells, so
 * the season and the expiry follow its clock, not a device clock that may be days off; the device's until the stats are in.
 */
export function useServerNow() {
  const { data: stats, dataUpdatedAt } = useMyStats()
  const [deviceNow, setDeviceNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setDeviceNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  return new Date(deviceNow + (stats ? stats.answeredAt - dataUpdatedAt : 0))
}
