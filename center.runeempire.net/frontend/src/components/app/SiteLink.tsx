import { Link } from 'react-router'

import { ExternalLink, type ExternalLinkProps } from './ExternalLink'

/**
 * A link from config/site.ts: our own page opens through the router (no reload), anything else as an ExternalLink.
 * `newTab` opens our own page in a new tab, so what is typed on this one is kept.
 */
export function SiteLink({ href, newTab = false, ...props }: ExternalLinkProps) {
  if (!href.startsWith('/')) return <ExternalLink href={href} {...props} />
  return newTab ? <ExternalLink href={href} newTab {...props} /> : <Link to={href} {...props} />
}
