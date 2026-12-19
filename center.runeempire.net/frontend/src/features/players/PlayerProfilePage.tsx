import { faUserSlash } from '@fortawesome/free-solid-svg-icons'
import { useLocation, useParams } from 'react-router'

import { BackLink } from '@/components/app/BackLink'
import { EmptyState } from '@/components/app/EmptyState'
import { Panel } from '@/components/app/Panel'
import { site } from '@/config/site'
import { NAME_PATTERN } from '@/features/auth/schemas'
import { Dashboard } from '@/features/home/Dashboard'
import { PROFILE_WORDING } from '@/features/home/wording'
import { enterAfter } from '@/lib/motion'

import { profileBack } from './links'
import { isMissingPlayer, usePlayerFriends, usePlayerProfile } from './profileApi'

/**
 * Another player's profile, /jatekosok/<name>: the same dashboard as the
 * overview with that player's numbers and friends (everything on it is
 * public to logged-in players, owner 2026-11-17). The back link returns to
 * where the profile was opened from (the search, the overview's friends,
 * another profile). A friend's profile opened from a profile is a new page:
 * keyed by the name, so it builds up again like any page.
 */
export function PlayerProfilePage() {
  const { name = '' } = useParams()
  return <Profile key={name.toLowerCase()} name={name} />
}

function Profile({ name }: { name: string }) {
  const { pathname, state } = useLocation()
  const back = profileBack(state)
  const profile = usePlayerProfile(name)
  const friends = usePlayerFriends(name)

  const backLink = (
    // Back to a profile: with its own back link, so the chain still ends at the search it started from (K2).
    <BackLink to={back.to} state={back.back && { back: back.back }}>
      {back.label}
    </BackLink>
  )

  if (!NAME_PATTERN.test(name) || isMissingPlayer(profile.error)) {
    return (
      <div className="flex flex-col gap-3.5 md:gap-5">
        <title>{`Játékosok | ${site.name}`}</title>
        {backLink}
        <Panel as="section" className="content-in flex flex-col" style={enterAfter(150)}>
          <EmptyState as="h1" icon={faUserSlash} title="Nincs ilyen játékos" text="Ezzel a névvel senki sem regisztrált a szerveren." />
        </Panel>
      </div>
    )
  }

  const shownName = profile.data?.name ?? name

  return (
    <div className="flex flex-col gap-3.5 md:gap-5">
      <title>{`${shownName} | ${site.name}`}</title>
      {backLink}
      <Dashboard
        wording={PROFILE_WORDING}
        name={shownName}
        registeredAt={profile.isFetched ? (profile.data?.registered_at ?? null) : undefined}
        stats={profile}
        friends={friends}
        friendBack={{ to: pathname, label: `Vissza: ${shownName}`, back }}
      />
    </div>
  )
}
