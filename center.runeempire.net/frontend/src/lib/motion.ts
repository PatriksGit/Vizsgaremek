import type { CSSProperties } from 'react'

/** Places a .content-in element in the page-load choreography (see index.css). */
export function enterAfter(milliseconds: number): CSSProperties {
  return { '--delay': milliseconds } as CSSProperties
}

/** Whether the visitor asked for less motion: movement started from code asks this, the stylesheet has its own media query. */
export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A list's page-load stagger: one step per item from the moment it replaces its skeletons, capped after six. */
export const staggerDelay = (index: number, stepMs: number) => Math.min(index, 6) * stepMs
