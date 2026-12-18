import { useEffect, useRef, useState } from 'react'

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Counts from `startAt` (0) up to target once, easing out, so a number "spins up" when
 * the page loads; delayMs holds it there until its element has appeared. A later target
 * is counted to from the number on screen, up or down: a number that should only move
 * when it changes starts at itself (BalanceBar).
 * With reduced motion it starts at the target instead.
 */
export function useCountUp(target: number, { startAt = 0, durationMs = 1200, delayMs = 0 } = {}) {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : startAt))
  // Where a count starts: startAt the first time, the number on screen when the target changes later.
  const shown = useRef(value)

  useEffect(() => {
    if (prefersReducedMotion()) return

    const from = shown.current
    if (from === target) return

    let frame = 0
    // Taken from the first frame: a frame's timestamp can be slightly earlier
    // than performance.now() here, which would make the progress negative.
    let start: number | undefined

    const tick = (now: number) => {
      start ??= now
      const progress = Math.min((now - start) / durationMs, 1)
      shown.current = Math.round(from + (target - from) * (1 - (1 - progress) ** 3))
      setValue(shown.current)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }

    const timer = setTimeout(() => {
      frame = requestAnimationFrame(tick)
    }, delayMs)

    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [target, durationMs, delayMs])

  // Reduced motion shows the target as it is, also when it arrives after the first render.
  return prefersReducedMotion() ? target : value
}
