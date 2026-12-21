import { Combobox } from '@base-ui/react/combobox'
import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'

import { FitLine } from '@/components/app/FitLine'
import { InputIcon } from '@/components/app/InputIcon'
import { focusRing, textBoxLook } from '@/components/app/interactive'
import { LabeledField, type FieldProps } from '@/components/app/LabeledField'
import { popupLook } from '@/components/app/Panel'
import { PlayerHead } from '@/components/app/PlayerHead'
import { useAccount } from '@/features/auth/queries'
import { morePlayersText, NAME_MAX_LENGTH, resultsFor, searchable, SEARCH_FAILED, SEARCH_MIN_LENGTH, SEARCH_PLACEHOLDER, TOO_SHORT, usePlayerSearch } from '@/features/players/api'
import { useDebounced } from '@/hooks/useDebounced'
import { formMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Cards shown at once: the list stays a short dropdown, and each one loads a skin. */
const SHOWN = 6

/** The search knows the website's accounts only: a friend who never registered is not among them. */
const NO_SUCH_PLAYER = 'Nincs ilyen regisztrált játékos.'

const LABEL = 'Kinek küldesz?'

type RecipientFieldProps = {
  /** The label's target: the page puts the focus there. */
  id: string
  /** The picked player's name, or null. */
  recipient: string | null
  onChange: (name: string | null) => void
  error?: string
}

/**
 * Who gets the runes (owner, 2026-12-18): from the second letter the matching players drop down as cards with their
 * heads, and only a picked one counts, so a name that does not exist or is misspelt cannot be sent to. The picked
 * player takes the box's place until the X puts the search back.
 */
export function RecipientField({ id, recipient, onChange, error }: RecipientFieldProps) {
  // After the X the caret goes back into the search box; on arrival, or when a sent transfer empties the form, it does not.
  const [cleared, setCleared] = useState(false)

  const change = (name: string | null) => {
    setCleared(name === null)
    onChange(name)
  }

  return (
    <LabeledField id={id} label={LABEL} error={error}>
      {(field) =>
        recipient === null ? (
          <RecipientSearch field={field} onPick={change} autoFocus={cleared} />
        ) : (
          <PickedRecipient field={field} name={recipient} onClear={() => change(null)} />
        )
      }
    </LabeledField>
  )
}

function PickedRecipient({ field, name, onClear }: { field: FieldProps; name: string; onClear: () => void }) {
  return (
    <div
      // A container: where large text leaves the name no room beside the head and the X, the name takes its own line under them.
      className={cn(
        'fade-in @container flex min-h-14 flex-wrap items-center gap-x-3 rounded-[10px] border bg-sunken pr-1.5 pl-3',
        field['aria-invalid'] ? 'border-danger' : 'border-primary/45',
      )}
    >
      <PlayerHead name={name} className="size-9 shrink-0 rounded-md" />
      {/* The whole name, never cut: it says who gets the runes. */}
      <FitLine className="min-w-0 flex-1 font-bold text-foreground @max-[13.5rem]:order-last @max-[13.5rem]:basis-full @max-[13.5rem]:pb-2">
        {name}
      </FitLine>
      <button
        type="button"
        id={field.id}
        aria-label={`${name} a címzett. Másik játékos választása`}
        aria-describedby={field['aria-describedby']}
        onClick={onClear}
        className={cn('ms-auto flex size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground', focusRing)}
      >
        <FontAwesomeIcon icon={faXmark} className="size-4" />
      </button>
    </div>
  )
}

function RecipientSearch({ field, onPick, autoFocus }: { field: FieldProps; onPick: (name: string) => void; autoFocus: boolean }) {
  const { data: account } = useAccount()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const query = text.trim()
  const search = usePlayerSearch(useDebounced(query))

  const result = resultsFor(search.data, query)
  const others = result?.players.map((player) => player.name).filter((name) => name.toLowerCase() !== account?.username) ?? []
  const names = others.slice(0, SHOWN)
  const more = (result?.more ?? 0) + others.length - names.length

  const status = (() => {
    if (query.length < SEARCH_MIN_LENGTH) return TOO_SHORT
    if (!searchable(query)) return NO_SUCH_PLAYER
    if (names.length > 0) return null
    if (result?.exact) return result.players.length > 0 ? 'Magadnak nem küldhetsz rúnát.' : NO_SUCH_PLAYER
    if (search.error && !search.isFetching) return formMessage(search.error, SEARCH_FAILED)
    return 'Keresés…'
  })()
  // Only the query's own answer is counted, and never as exact when there are more than the cards show.
  const found = !result?.exact ? 'Keresés…' : more > 0 ? `Több mint ${names.length} találat` : `${names.length} találat`

  return (
    <Combobox.Root
      items={names}
      // The backend has filtered them.
      filter={null}
      value={null}
      onValueChange={(name: string | null) => name !== null && onPick(name)}
      inputValue={text}
      // Only what the player types: on closing, the box would empty itself because nothing is picked.
      onInputValueChange={(typed, { reason }) => reason === 'input-change' && setText(typed)}
      open={open && query !== ''}
      onOpenChange={setOpen}
      autoHighlight
    >
      <div className="relative">
        <InputIcon icon={faMagnifyingGlass} className="left-4" />
        <Combobox.Input
          {...field}
          // The label's text again: while the list is open Base UI hides the rest of the page, the label too, from screen readers.
          aria-label={LABEL}
          placeholder={SEARCH_PLACEHOLDER}
          maxLength={NAME_MAX_LENGTH}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
          className={cn(textBoxLook, 'h-14 pr-4 pl-11 text-base')}
        />
      </div>

      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} className="isolate z-50 outline-none">
          <Combobox.Popup
            className={cn(
              popupLook,
              'drop-in max-h-[min(24rem,var(--available-height))] w-(--anchor-width) [scrollbar-width:thin] overflow-y-auto overscroll-contain rounded-[10px] bg-popover p-1.5',
            )}
          >
            <Combobox.Status>
              {status ? <p className="px-3 py-2.5 text-sm text-muted-foreground">{status}</p> : <span className="sr-only">{found}</span>}
            </Combobox.Status>
            <Combobox.List className={cn('flex flex-col gap-1 outline-none empty:hidden transition-opacity', !result?.exact && 'opacity-70')}>
              {(name: string) => (
                <Combobox.Item
                  key={name}
                  value={name}
                  className="flex min-h-13 cursor-pointer items-center gap-3 rounded-lg border border-transparent px-2.5 py-1.5 outline-none select-none data-highlighted:border-primary/60 data-highlighted:bg-raised"
                >
                  <PlayerHead name={name} className="size-9 shrink-0 rounded-md" />
                  {/* Whole here too: two long names may differ only at their end. */}
                  <FitLine className="min-w-0 flex-1 font-bold text-foreground">{name}</FitLine>
                </Combobox.Item>
              )}
            </Combobox.List>
            {names.length > 0 && more > 0 && (
              <p className="px-3 pt-2 pb-1.5 text-center text-[13px] text-muted-foreground">{morePlayersText(more)}</p>
            )}
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
