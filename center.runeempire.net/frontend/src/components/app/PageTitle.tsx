import { enterAfter } from '@/lib/motion'

/** A page's visible title, centred over its column (Játékosok, Rangok, Rúnák, Átutalás, Napló); first in the page-load build-up. */
export function PageTitle({ children }: { children: string }) {
  return (
    <h1 className="content-in text-center font-heading text-4xl font-bold text-foreground md:text-5xl" style={enterAfter(100)}>
      {children}
    </h1>
  )
}
