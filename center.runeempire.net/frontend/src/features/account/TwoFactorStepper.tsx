import { faCheck } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type Step = 1 | 2 | 3

const STEPS: { step: Step; label: string }[] = [
  { step: 1, label: 'Alkalmazás' },
  { step: 2, label: 'QR-kód' },
  { step: 3, label: 'Kód' },
]

/** Where the player is in the setup: done steps get a check, the open one is gold. */
export function TwoFactorStepper({ current }: { current: Step }) {
  return (
    // Wraps: with large browser text the three steps are wider than a phone's popup.
    <ol aria-label="Lépések" className="flex flex-wrap items-center gap-2">
      {STEPS.map(({ step, label }, index) => {
        const done = step < current
        const active = step === current
        return (
          <li key={step} aria-current={active ? 'step' : undefined} className="flex flex-1 items-center gap-2 last:flex-none">
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-7 flex-none items-center justify-center rounded-full text-xs font-extrabold transition-colors',
                  active && 'bg-primary text-primary-foreground',
                  done && 'bg-primary/15 text-primary',
                  !active && !done && 'bg-raised text-faint',
                )}
              >
                {done ? <FontAwesomeIcon icon={faCheck} className="size-3" /> : step}
              </span>
              <span className={cn('text-[13px] font-bold whitespace-nowrap', active ? 'text-foreground' : 'text-muted-foreground max-sm:sr-only')}>
                {label}
                {done && <span className="sr-only"> (kész)</span>}
              </span>
            </span>
            {index < STEPS.length - 1 && (
              <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-line">
                <span
                  className={cn(
                    'block h-full origin-left bg-primary/50 transition-transform duration-200 ease-out motion-reduce:transition-none',
                    done ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** What a step asks for, at its top. */
export function StepHeading({ children, description }: { children: ReactNode; description: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-lg font-bold text-foreground">{children}</h3>
      <p className="text-sm text-balance text-muted-foreground">{description}</p>
    </div>
  )
}
