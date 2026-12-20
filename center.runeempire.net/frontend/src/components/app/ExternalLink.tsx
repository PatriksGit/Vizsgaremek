import type { ComponentProps } from 'react'

export type ExternalLinkProps = ComponentProps<'a'> & { href: string; newTab?: boolean }

/** A link out of the site: it opens in a new tab and tells a screen reader so. '#' (no page yet) stays a plain link. */
export function ExternalLink({ href, newTab = href.startsWith('https://'), children, ...props }: ExternalLinkProps) {
  return (
    <a href={href} {...(newTab && { target: '_blank', rel: 'noopener noreferrer' })} {...props}>
      {children}
      {newTab && <span className="sr-only"> (új lapon nyílik)</span>}
    </a>
  )
}
