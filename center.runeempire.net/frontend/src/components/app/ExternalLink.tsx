import type { ComponentProps } from 'react'

/** A link out of the site: it opens in a new tab and tells a screen reader so. '#' (no page yet) stays a plain link. */
export function ExternalLink({ href, children, ...props }: ComponentProps<'a'> & { href: string }) {
  const newTab = href.startsWith('https://')
  return (
    <a href={href} {...(newTab && { target: '_blank', rel: 'noopener noreferrer' })} {...props}>
      {children}
      {newTab && <span className="sr-only"> (új lapon nyílik)</span>}
    </a>
  )
}
