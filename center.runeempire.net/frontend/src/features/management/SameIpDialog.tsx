import { faEye, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { managementPlayerPage } from '@/features/app/nav'
import { cn } from '@/lib/utils'

import { dialogClass, dialogCloseClass, dialogHeaderClass, dialogTitleClass } from './look'
import { IconButton, StatTile, Tag } from './ui'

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
      <StatTile size="sm" label="Fiókok azonos IP-ről">
        <span className="text-soft">Nincs</span>
      </StatTile>
    )
  }
  return (
    <>
      <StatTile
        size="sm"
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
export function SameIpDialog({
  accounts,
  open,
  onOpenChange,
}: {
  accounts: { name: string }[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={cn(dialogClass, 'sm:max-w-95')}>
        <div className={dialogHeaderClass}>
          <div className="flex min-w-0 items-center gap-2.5">
            <DialogTitle className={dialogTitleClass}>Fiókok azonos IP-ről</DialogTitle>
            <Tag tone="neutral">{sameIpCount(accounts)}</Tag>
          </div>
          <DialogClose aria-label="Bezárás" title="Bezárás" className={dialogCloseClass}>
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" className="size-4.5" />
          </DialogClose>
        </div>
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
      </DialogContent>
    </Dialog>
  )
}
