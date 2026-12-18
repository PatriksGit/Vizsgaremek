import { faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Link, type LinkProps } from 'react-router'

import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { focusRing } from './interactive'

/** The way back over a page's content: 44 px tall on phones, its extra height taken out of the spacing. */
export function BackLink({ className, children, ...link }: Omit<LinkProps, 'style'>) {
  return (
    <Link
      {...link}
      className={cn(
        'content-in inline-flex items-center gap-2 self-start rounded-md text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground max-md:-my-3 max-md:min-h-11',
        focusRing,
        className,
      )}
      style={enterAfter(100)}
    >
      <FontAwesomeIcon icon={faArrowLeft} className="size-3.5" aria-hidden="true" />
      {children}
    </Link>
  )
}
