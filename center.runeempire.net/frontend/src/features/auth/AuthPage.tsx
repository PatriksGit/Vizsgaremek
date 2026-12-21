import { faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'
import { Link, matchPath, useLocation } from 'react-router'

import { site } from '@/config/site'
import { PAGES } from '@/features/app/nav'
import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { AuthShowcase } from './AuthShowcase'
import { AuthTabs, type AuthMode } from './AuthTabs'
import { ForgotPasswordForm } from './ForgotPasswordForm'
import { useFromState } from './fromState'
import { LoginForm } from './LoginForm'
import { useAccount } from './queries'
import { RegisterForm } from './RegisterForm'
import { ServerBackdrop } from './ServerBackdrop'
import { quietLinkClass, slideTiming } from './styles'

const TITLES: Record<AuthMode, string> = { login: 'Belépés', register: 'Regisztráció', forgot: 'Elfelejtett jelszó' }

/** Matched like the routes themselves: /register/ and /Register open the registration form too. */
function modeFor(pathname: string): AuthMode {
  if (matchPath('/register', pathname)) return 'register'
  if (matchPath('/forgot-password', pathname)) return 'forgot'
  return 'login'
}

/**
 * Login, registration and the forgotten password on one glass card: the info
 * panel stays on the left, and the forms slide past each other on the right
 * (login on the left of the other two). Every form stays mounted, so
 * switching back and forth keeps what was typed.
 */
export function AuthPage() {
  const { pathname } = useLocation()
  const mode = modeFor(pathname)

  return (
    // Phones: from the top, since the card is as tall as the open form: centred, the tabs jumped away under the finger.
    // From md the card's top is fixed where the registration's first step (the tallest) is centred, for the same reason.
    <main className="relative isolate flex min-h-dvh justify-center bg-background px-4 py-10 sm:px-6 items-start md:pt-[max(2.5rem,calc(50dvh-24.125rem))]">
      <title>{`${TITLES[mode]} | ${site.name}`}</title>
      <ServerBackdrop />

      {/* grid-cols-1 (minmax(0, 1fr)): the column never grows past the card for a word or a field that does not fit
          (large browser text); wrap-anywhere breaks such a word instead of letting the card cut it off. */}
      <div className="card-rise glass grid w-full max-w-4xl grid-cols-1 overflow-hidden wrap-anywhere md:min-h-193 md:grid-cols-2">
        <AuthShowcase className="border-white/10 max-md:border-b md:border-r" />

        {/* The three forms share one grid cell, so the column is as tall as the tallest one.
            The entrance plays on this wrapper: the slides' own opacity drives the slide. */}
        <div className="content-in grid grid-cols-1 overflow-hidden" style={enterAfter(500)}>
          <FormSlide mode={mode} active={mode === 'login'} from="left">
            <LoginForm />
          </FormSlide>
          <FormSlide mode={mode} active={mode === 'register'} from="right">
            <RegisterForm />
          </FormSlide>
          <FormSlide mode={mode} active={mode === 'forgot'} from="right" header={<BackLink />}>
            <ForgotPasswordForm />
          </FormSlide>
        </div>
      </div>
    </main>
  )
}

type FormSlideProps = {
  mode: AuthMode
  active: boolean
  from: 'left' | 'right'
  /** What sits above the form: the Belépés/Regisztráció tabs unless given. */
  header?: ReactNode
  children: ReactNode
}

/**
 * One form with its tabs, centred in the slider. The inactive one waits off
 * to its side, faded and inert (no focus, hidden from screen readers). Phones
 * show only the active form, so the card is not as tall as the longer one,
 * and the form arriving there glides in from its side instead of sliding.
 */
function FormSlide({ mode, active, from, header, children }: FormSlideProps) {
  return (
    <div
      inert={!active}
      className={cn(
        'col-start-1 row-start-1 flex flex-col justify-start gap-6 p-6 sm:p-8',
        'transition-[translate,opacity]', slideTiming,
        active
          ? 'translate-x-0 opacity-100'
          : cn('opacity-0 max-md:hidden', from === 'left' ? '-translate-x-full' : 'translate-x-full'),
      )}
    >
      {header ?? <AuthTabs mode={mode} />}
      {/* Phones: only the form glides in; the tabs just tapped stay still above it. */}
      <div
        className={cn(
          'max-md:animate-in max-md:fade-in max-md:duration-300 max-md:ease-out max-md:motion-reduce:animate-none',
          from === 'left' ? 'max-md:slide-in-from-left-8' : 'max-md:slide-in-from-right-8',
        )}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * Back from the forgotten password panel: to the login (with the page a guest asked for, auth K2),
 * or for a logged-in player to the settings.
 */
function BackLink() {
  const { data: account } = useAccount()
  const fromState = useFromState()

  return (
    <Link
      to={account ? PAGES.settings : '/login'}
      state={account ? null : fromState}
      className={cn('inline-flex items-center gap-2 self-start', quietLinkClass)}
    >
      <FontAwesomeIcon icon={faArrowLeft} aria-hidden="true" className="size-3" />
      {account ? 'Vissza' : 'Vissza a belépéshez'}
    </Link>
  )
}
