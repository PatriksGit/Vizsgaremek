import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ComponentProps, MouseEventHandler, ReactNode } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { cn } from '@/lib/utils'

import { boxedInputClass, fieldBoxClass } from './look'

/**
 * The canvas's two-part switch, kept a real radio group (the site's rule: radios stay radios): a fieldset named by its
 * visually hidden legend, one radio per part, the chosen part gold-tinted. The keys are the browser's own radio-group
 * keys (no handler here). A label may hold more than text (a colour swatch). Both parts share one row (basis-0 grow:
 * equal widths, their text wraps instead); in a switch under 15rem (a large text size on a phone; 240 px at 100 %, so
 * a 320 px phone keeps the row) they stack -- why: a word wider than half the row ("LuckPerms") ran into the other part.
 * `disabled` goes on each radio too: a radio under a disabled fieldset still reports `disabled` false.
 */
export function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  disabled,
}: {
  legend: string
  name: string
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <fieldset disabled={disabled} className="@container min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="flex gap-1 rounded-[12px] border border-field-line bg-background p-1 @max-[15rem]:flex-col @max-[15rem]:*:basis-auto">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-10 min-w-0 grow basis-0 cursor-pointer flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-[8px] border border-transparent px-3 py-1.5 text-center text-sm leading-tight font-bold text-soft transition-colors select-none hover:text-foreground has-checked:border-primary/30 has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary/60 has-disabled:cursor-default has-disabled:opacity-60 max-md:min-h-11"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              disabled={disabled}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** The icon button's drawn squares: 32 px (a tile's "Fiókok megnyitása"), 40 px (a row's copy), 44 px; always 44 below md. */
const ICON_BUTTON_SIZES = { sm: 'size-8', md: 'size-10', lg: 'size-11' } as const

function iconButtonLook(size: keyof typeof ICON_BUTTON_SIZES) {
  return cn(
    'grid shrink-0 cursor-pointer place-items-center rounded-[8px] border border-line bg-raised text-foreground transition-colors hover:text-primary disabled:cursor-default disabled:opacity-60 max-md:size-11',
    ICON_BUTTON_SIZES[size],
    focusRing,
  )
}

/**
 * A square icon-only button, named by `label` (aria-label) and shown as its tooltip (title). `size` sm / md / lg is
 * 32 / 40 / 44 px from md (md by default); below md always 44 px.
 */
export function IconButton({
  icon,
  label,
  size = 'md',
  className,
  type = 'button',
  ...props
}: Omit<ComponentProps<'button'>, 'children'> & { icon: IconDefinition; label: string; size?: keyof typeof ICON_BUTTON_SIZES }) {
  return (
    <button type={type} aria-label={label} title={label} className={cn(iconButtonLook(size), className)} {...props}>
      <FontAwesomeIcon icon={icon} className="size-4.5" aria-hidden="true" />
    </button>
  )
}

/** IconButton's link twin (a router link, e.g. the ranks list's pencil): the same look, sizes and naming. */
export function IconLink({
  icon,
  label,
  to,
  size = 'md',
  className,
  onClick,
}: {
  icon: IconDefinition
  label: string
  to: string
  size?: keyof typeof ICON_BUTTON_SIZES
  className?: string
  onClick?: MouseEventHandler<HTMLAnchorElement>
}) {
  return (
    <Link to={to} aria-label={label} title={label} onClick={onClick} className={cn(iconButtonLook(size), className)}>
      <FontAwesomeIcon icon={icon} className="size-4.5" aria-hidden="true" />
    </Link>
  )
}

/** The search field of the players page and the Napló: the magnifier inside, 44 px, 16 px text on phones. */
export function SearchBox({
  label,
  placeholder,
  value,
  onChange,
  describedBy,
  maxLength,
}: {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  describedBy?: string
  maxLength?: number
}) {
  return (
    <label className={cn(fieldBoxClass, 'w-auto bg-card text-muted-foreground')}>
      <FontAwesomeIcon icon={faMagnifyingGlass} className="size-4 shrink-0" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        aria-describedby={describedBy}
        maxLength={maxLength}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={boxedInputClass}
      />
    </label>
  )
}
