import { useEffect, useRef, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * A box that scrolls a wide table sideways inside a Card and fades its content out at an edge with more past it
 * (index.css .scroll-fade, from the data-more-left / data-more-right this sets on scroll and resize). From lg the
 * tables fit and nothing fades; a large browser text size or very long values can still make one scroll.
 */
export function ScrollX({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = box.current
    if (!element) return
    // Attributes, not state: a scroll re-renders nothing.
    const mark = () => {
      const past = element.scrollWidth - element.clientWidth
      element.toggleAttribute('data-more-left', element.scrollLeft > 1)
      element.toggleAttribute('data-more-right', element.scrollLeft < past - 1)
    }
    mark()
    element.addEventListener('scroll', mark, { passive: true })
    // The box (the window) and its table (rows arriving) both change what is past the edges.
    const observer = new ResizeObserver(mark)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    return () => {
      element.removeEventListener('scroll', mark)
      observer.disconnect()
    }
  }, [])
  return (
    <div ref={box} className={cn('scroll-fade overflow-x-auto', className)}>
      {children}
    </div>
  )
}
