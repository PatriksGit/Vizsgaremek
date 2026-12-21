import { site } from '@/config/site'
import { enterAfter } from '@/lib/motion'

/**
 * A page's name: the browser tab's (<title>) and the visible h1, centred over its column; first in the page-load
 * build-up.
 */
export function PageTitle({ children }: { children: string }) {
  return (
    <>
      <title>{`${children} | ${site.name}`}</title>
      {/* 15vw: with large browser text "Beállítások" (about 5.2em) stays inside a phone's window. */}
      <h1
        className="content-in text-center font-heading text-4xl font-bold text-foreground max-md:text-[min(2.25rem,15vw)] md:text-5xl"
        style={enterAfter(100)}
      >
        {children}
      </h1>
    </>
  )
}
