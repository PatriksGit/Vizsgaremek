import { site } from '@/config/site'

/**
 * Not a link: the site has one page per state, and on the auth page a link
 * home would bounce back to the login and lose what was typed in the forms.
 */
export function Logo() {
  return (
    // Large browser text on a phone: the name goes under the logo, and is never wider than the window (12vw: the name is about 6em wide).
    <span className="inline-flex flex-wrap items-center gap-3">
      <img src={site.logoUrl} alt="" width={48} height={48} className="size-12 drop-shadow-[0_2px_8px_rgb(0_0_0/0.5)]" />
      <span className="font-heading text-[min(1.5rem,12vw)] leading-none tracking-wide text-foreground">{site.serverName}</span>
    </span>
  )
}
