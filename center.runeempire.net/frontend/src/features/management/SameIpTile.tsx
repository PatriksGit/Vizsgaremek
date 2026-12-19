import { faEye } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { managementPlayerPage } from '@/features/app/nav'
import { cn } from '@/lib/utils'

import { StatTile } from './cards'
import { IconButton } from './controls'
import { PopupDialog } from './dialogs'
import { Tag } from './Tag'

/** The backend lists at most this many same-IP accounts: a full list reads "20+". */
const SAME_IP_CAP = 20

/** The count of a same-IP list, "20+" at the backend's cap. */
function sameIpCount(accounts: { name: string }[]) {
  return accounts.length >= SAME_IP_CAP ? `${SAME_IP_CAP}+` : String(accounts.length)
}

/**
 * "Fiókok azonos IP-ről" (the tile): "N fiók" ("20+ fiók" at the cap) with the eye button that opens the popup; none
 * -> "Nincs" and no button.
 */
export function SameIpTile({ accounts }: { accounts: { name: string }[] }) {
  const [open, setOpen] = useState(false)
  if (accounts.length === 0) {
    return (
      <StatTile label="Fiókok azonos IP-ről">
        <span className="text-soft">Nincs</span>
      </StatTile>
    )
  }
  return (
    <>
      <StatTile
        label="Fiókok azonos IP-ről"
        action={
          // -my-1 as drawn: the 32 px button does not make the tile taller than its neighbours.
          <IconButton
            icon={faEye}
            size="sm"
            label="Azonos IP-ről használt fiókok megnyitása"
            onClick={() => setOpen(true)}
            className="-my-1"
          />
        }
      >
        {`${sameIpCount(accounts)} fiók`}
      </StatTile>
      <SameIpDialog accounts={accounts} open={open} onOpenChange={setOpen} />
    </>
  )
}

/**
 * "Fiókok azonos IP-ről" (artboards AzonosIp, MobilAzonosIp): a popup at most 380 px wide, the count beside its title,
 * one 48 px row per account (the 28 px head and the name), each a link to that player's page; the list scrolls past
 * 320 px. Following a row closes the popup (the page of the next player starts afresh anyway: it is keyed by name).
 */
function SameIpDialog({
  accounts,
  open,
  onOpenChange,
}: {
  accounts: { name: string }[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <PopupDialog
      title="Fiókok azonos IP-ről"
      beside={<Tag tone="neutral">{sameIpCount(accounts)}</Tag>}
      open={open}
      onOpenChange={onOpenChange}
      className="sm:max-w-95"
    >
        <ul className="flex max-h-80 flex-col overflow-y-auto p-2">
          {accounts.map(({ name }) => (
            <li key={name}>
              <Link
                to={managementPlayerPage(name)}
                onClick={() => onOpenChange(false)}
                className={cn(
                  'flex min-h-12 items-center gap-3 rounded-[10px] px-3 font-bold text-foreground transition-colors hover:bg-raised hover:text-primary',
                  focusRing,
                )}
              >
                <PlayerHead name={name} className="size-7 shrink-0 rounded-[5px]" />
                <span className="min-w-0 wrap-anywhere">{name}</span>
              </Link>
            </li>
          ))}
        </ul>
    </PopupDialog>
  )
}
