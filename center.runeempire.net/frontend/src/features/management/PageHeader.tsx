import { faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { site } from '@/config/site'
import { MANAGEMENT_NAV } from '@/features/app/nav'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

/** The page's <title> ("<page> | Management | RuneCenter") alone: for a page whose visible h1 is its own (the player's name). */
export function DocTitle({ title }: { title: string }) {
  return <title>{`${title} | ${MANAGEMENT_NAV.label} | ${site.name}`}</title>
}

/** The header's way back: a quiet arrow link, 44 px tall to tap. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      onClick={blurAfterPointerClick}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground [&:hover_svg]:-translate-x-0.5',
        focusRing,
      )}
    >
      <FontAwesomeIcon icon={faArrowLeft} className="size-3.5 transition-transform duration-150" aria-hidden="true" />
      {label}
    </Link>
  )
}

/**
 * The page's visible header (owner, 2026-12-04, the "vékony fejléc": the icon rail no longer names the page): the
 * <title>, an optional way back ("← Gazdaság /") and the h1 in the heading serif. `heading` replaces the h1's visible
 * content when it shows more than the title (a rank's prefix image before its name); the h1 is then named by `title`.
 */
export function PageHeader({ title, heading, back }: { title: string; heading?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <header className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <DocTitle title={title} />
      {back && (
        <>
          <BackLink to={back.to} label={back.label} />
          <span aria-hidden="true" className="text-faint">
            /
          </span>
        </>
      )}
      <h1
        aria-label={heading ? title : undefined}
        className="flex min-w-0 items-center gap-3 font-heading text-2xl leading-tight wrap-anywhere text-foreground md:text-[28px]"
      >
        {heading ?? title}
      </h1>
    </header>
  )
}
