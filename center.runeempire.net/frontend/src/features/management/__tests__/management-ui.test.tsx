/**
 * The shared pieces of the Management restyle (Task 20; the 2026-12-03 canvas): the bordered tag's tones and the rank
 * tag, the stat tiles and the form card, the segmented control (a real radio group), the empty state, the icon-only
 * button and its link twin, a rank's in-game prefix image, the staff-log kinds and the one staff-log row.
 */
import { faMagnifyingGlass, faPen, faTrash } from '@fortawesome/free-solid-svg-icons'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { EmptyState } from '@/components/app/EmptyState'
import { NativeSelect } from '@/components/ui/native-select'
import { fieldBoxClass, inputClass } from '@/features/management/look'
import { kindOf, LOG_KINDS } from '@/features/management/logKinds'
import type { ManagementAction } from '@/features/management/playersApi'
import { ActionRow } from '@/features/management/ActionRow'
import {
  FormCard,
  IconButton,
  IconLink,
  RankImage,
  RankMark,
  RankTag,
  SearchBox,
  Segmented,
  StatTile,
  Tag,
  ConfirmDialog,
  dialogTitleClass,
  PopupDialog,
} from '@/features/management/ui'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Handler } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

it('a tag takes its tone', () => {
  render(
    <>
      <Tag tone="neutral">Offline</Tag>
      <Tag tone="gold">E-mail csere</Tag>
      <Tag tone="ok">Online</Tag>
      <Tag tone="danger">Zárolva</Tag>
      <Tag className="text-lock">Saját</Tag>
    </>,
  )

  // The block's looks: a 1 px edge in the tone (/30), the neutral on the field edge.
  expect(screen.getByText('Offline').className).toContain('text-soft')
  expect(screen.getByText('Offline').className).toContain('border-line')
  expect(screen.getByText('E-mail csere').className).toContain('text-primary')
  expect(screen.getByText('E-mail csere').className).toContain('border-primary/30')
  expect(screen.getByText('Online').className).toContain('text-ok')
  expect(screen.getByText('Online').className).toContain('border-ok/30')
  expect(screen.getByText('Zárolva').className).toContain('text-danger')
  expect(screen.getByText('Zárolva').className).toContain('border-danger/30')
  // Without a tone the caller colours it.
  const own = screen.getByText('Saját').className
  expect(own).toContain('text-lock')
  expect(own).not.toContain('text-soft')
})

it("a rank tag wears the rank's colour with a stronger edge of it", () => {
  render(
    <>
      <RankTag rank={{ name: 'Manager', color: '#5FBF7A' }} />
      <RankTag rank={{ name: 'Játékos', color: null }} />
    </>,
  )

  const manager = screen.getByText('Manager')
  expect(manager.style.backgroundColor).toContain('14%')
  // The tag's own 1 px edge, coloured with a 30% tint of the rank's colour.
  expect(manager.classList).toContain('border')
  expect(manager.style.borderColor).toContain('30%')
  expect(manager.style.borderColor).toContain('rgb(95, 191, 122)')
  expect(screen.getByText('Játékos').className).toContain('border-line')
})

it('a large stat tile and a small one with its side text', () => {
  render(
    <>
      <StatTile size="lg" label="Regisztrált játékos" hint="+3 az elmúlt 7 napban">
        16
      </StatTile>
      <StatTile size="sm" label="Vásárolt rang" aside="dec. 28-ig">
        Caster
      </StatTile>
    </>,
  )

  expect(screen.getByText('16').className).toContain('text-4xl')
  expect(screen.getByText('+3 az elmúlt 7 napban')).toBeTruthy()
  expect(screen.getByText('Caster').className).toContain('text-[17px]')
  expect(screen.getByText('dec. 28-ig').className).toContain('text-muted-foreground')
})

it("a form card's title is a heading inside it", () => {
  render(
    <FormCard title="Alapadatok">
      <label>
        Név <input />
      </label>
    </FormCard>,
  )

  const heading = screen.getByRole('heading', { level: 2, name: 'Alapadatok' })
  expect(heading.closest('section')?.contains(screen.getByRole('textbox'))).toBe(true)
})

function Switch({ disabled, onChange }: { disabled?: boolean; onChange?: (value: string) => void }) {
  const [value, setValue] = useState('luckperms')
  return (
    <Segmented
      legend="Szín"
      name="color-source"
      options={[
        // A label may hold more than text: a colour swatch.
        {
          value: 'luckperms',
          label: (
            <>
              <span aria-hidden="true" className="size-3.5 rounded-sm" />
              LuckPerms színe
            </>
          ),
        },
        { value: 'own', label: 'Saját szín' },
      ]}
      value={value}
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
      disabled={disabled}
    />
  )
}

it('the two parts of a Segmented share one row at any width and may wrap their text', () => {
  render(<Switch />)

  const labels = screen.getAllByRole('radio').map((radio) => radio.closest('label')!)
  expect(labels).toHaveLength(2)
  for (const label of labels) {
    expect(label.className).toContain('basis-0')
    expect(label.className).toContain('grow')
    expect(label.className).toContain('min-w-0')
    expect(label.className).not.toContain('basis-47.5')
  }
  expect(labels[0].parentElement?.className).not.toContain('flex-wrap')
})

it('form controls use the field edge', () => {
  render(
    <>
      <SearchBox label="Keresés" placeholder="Írj" value="" onChange={() => {}} />
      <Switch />
      <NativeSelect aria-label="Szűrő">
        <option>a</option>
      </NativeSelect>
      <input aria-label="Szöveg" className={inputClass} />
      <div data-testid="box" className={fieldBoxClass} />
    </>,
  )

  const controls = [
    screen.getByRole('searchbox', { name: 'Keresés' }).closest('label'),
    screen.getByRole('group', { name: 'Szín' }).querySelector('div'),
    screen.getByRole('combobox', { name: 'Szűrő' }),
    screen.getByRole('textbox', { name: 'Szöveg' }),
    screen.getByTestId('box'),
  ]
  for (const control of controls) {
    const classes = (control as HTMLElement).classList
    expect(classes.contains('border-field-line')).toBe(true)
    expect(classes.contains('border-line')).toBe(false)
  }
})

it('a search box forwards its length limit and turns autocomplete and spellcheck off', () => {
  render(<SearchBox label="Keresés" placeholder="Írj" value="" onChange={() => {}} maxLength={64} />)

  const input = screen.getByRole('searchbox', { name: 'Keresés' }) as HTMLInputElement
  expect(input.maxLength).toBe(64)
  expect(input.getAttribute('autocomplete')).toBe('off')
  expect(input.getAttribute('spellcheck')).toBe('false')
})

it('a segmented control is a radio group', () => {
  const onChange = vi.fn()
  render(<Switch onChange={onChange} />)

  const group = screen.getByRole('group', { name: 'Szín' })
  const [luckperms, own] = within(group).getAllByRole('radio') as HTMLInputElement[]
  expect(within(group).getAllByRole('radio')).toHaveLength(2)
  expect(luckperms.checked).toBe(true)
  expect(own.checked).toBe(false)
  expect(screen.getByRole('radio', { name: 'Saját szín' })).toBe(own)
  expect(screen.getByRole('radio', { name: 'LuckPerms színe' })).toBe(luckperms)

  // A click chooses (the arrow keys are the browser's own radio keys: checked in the browser pass, not in jsdom).
  fireEvent.click(own)
  expect(own.checked).toBe(true)
  expect(luckperms.checked).toBe(false)
  expect(onChange).toHaveBeenLastCalledWith('own')

  fireEvent.click(luckperms)
  expect(luckperms.checked).toBe(true)
  expect(onChange).toHaveBeenLastCalledWith('luckperms')
})

it('a disabled segmented control disables both radios', () => {
  render(<Switch disabled />)

  const radios = screen.getAllByRole('radio') as HTMLInputElement[]
  expect(radios.map((radio) => radio.disabled)).toEqual([true, true])
})

it('an empty state shows its title, text and action', () => {
  render(
    <EmptyState icon={faMagnifyingGlass} title="Nincs találat" text="Erre a keresésre és szűrésre egy játékos sem illik.">
      <button type="button">Szűrők törlése</button>
    </EmptyState>,
  )

  expect(screen.getByText('Nincs találat')).toBeTruthy()
  expect(screen.getByText('Erre a keresésre és szűrésre egy játékos sem illik.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Szűrők törlése' })).toBeTruthy()
})

it('an icon button is named by its label', () => {
  const onClick = vi.fn()
  render(<IconButton icon={faTrash} label="Eltávolítás" onClick={onClick} />)

  const button = screen.getByRole('button', { name: 'Eltávolítás' })
  expect(button.getAttribute('title')).toBe('Eltávolítás')
  expect(button.getAttribute('type')).toBe('button')
  fireEvent.click(button)
  expect(onClick).toHaveBeenCalledOnce()
})

it('an icon button takes its drawn size, 44 px below md', () => {
  render(
    <>
      <IconButton icon={faTrash} label="Kicsi" size="sm" />
      <IconButton icon={faTrash} label="Közepes" />
      <IconButton icon={faTrash} label="Nagy" size="lg" />
    </>,
  )

  expect(screen.getByRole('button', { name: 'Kicsi' }).className).toContain('size-8')
  expect(screen.getByRole('button', { name: 'Közepes' }).className).toContain('size-10')
  expect(screen.getByRole('button', { name: 'Nagy' }).className).toContain('size-11')
  for (const button of screen.getAllByRole('button')) expect(button.className).toContain('max-md:size-11')
})

it('an icon link is a router link named by its label', () => {
  render(
    <MemoryRouter>
      <IconLink icon={faPen} label="Caster szerkesztése" to="/management/gazdasag/rangok/caster" size="sm" />
    </MemoryRouter>,
  )

  const link = screen.getByRole('link', { name: 'Caster szerkesztése' })
  expect(link.getAttribute('href')).toBe('/management/gazdasag/rangok/caster')
  expect(link.getAttribute('title')).toBe('Caster szerkesztése')
  expect(link.className).toContain('size-8')
  expect(link.textContent).toBe('')
})

function shopRank(group: string, name: string, prefixUrl: string | null) {
  return { group, name, details: '', gif_url: null, prefix_url: prefixUrl, prices: [], season_ends_at: null, color: null }
}

function renderRankImage(group: string) {
  installFakeBackend({
    'GET /ranks': () => ({
      status: 200,
      data: { data: [shopRank('caster', 'Caster', '/rank_icons/caster.png'), shopRank('sage', 'Sage', null)] },
    }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <p data-testid="box">
        <RankImage group={group} />
      </p>
    </QueryClientProvider>,
  )
  return client
}

it('a rank image shows the prefix image named by the rank', async () => {
  renderRankImage('caster')

  const image = await screen.findByRole('img', { name: 'Caster' })
  expect(image.getAttribute('src')).toBe('/rank_icons/caster.png')
  expect(image.className).toContain('pixelated')
})

it('a rank image never grows past its box and scales down with its aspect ratio', async () => {
  renderRankImage('caster')

  const image = await screen.findByRole('img', { name: 'Caster' })
  // jsdom has no layout: the classes are what the browser reads.
  expect(image.className).toContain('max-w-full')
  expect(image.className).toContain('object-contain')
  expect(image.className).not.toContain('max-w-none')
})

/** A rank with a prefix rendered beside the box: once its image shows, the shop's answer has arrived. */
async function afterTheShopAnswered(client: QueryClient) {
  render(
    <QueryClientProvider client={client}>
      <RankImage group="caster" />
    </QueryClientProvider>,
  )
  await screen.findByRole('img', { name: 'Caster' })
}

it('a group without a shop rank shows its name', async () => {
  await afterTheShopAnswered(renderRankImage('ghost'))

  expect(within(screen.getByTestId('box')).getByText('ghost')).toBeTruthy()
  expect(within(screen.getByTestId('box')).queryByRole('img')).toBeNull()
})

it('a rank without a prefix image shows its name', async () => {
  await afterTheShopAnswered(renderRankImage('sage'))

  // The group's name, not the shop's "Sage" (that is only the image's alt), and no image.
  expect(within(screen.getByTestId('box')).getByText('sage')).toBeTruthy()
  expect(within(screen.getByTestId('box')).queryByRole('img')).toBeNull()
})

describe('RankMark', () => {
  function renderMark(group: string, name: string, color: string | null, shop: Handler = shopAnswer) {
    installFakeBackend({ 'GET /ranks': shop })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <p data-testid="mark">
          <RankMark rank={{ group, name, color }} />
        </p>
      </QueryClientProvider>,
    )
  }
  const shopAnswer: Handler = () => ({
    status: 200,
    data: { data: [shopRank('caster', 'Caster', '/rank_icons/caster.png'), shopRank('sage', 'Sage', null)] },
  })

  it('shows the prefix image named by the rank when the shop has one', async () => {
    renderMark('caster', 'Caster', '#A13FD6')

    const image = await screen.findByRole('img', { name: 'Caster' })
    expect(image.getAttribute('src')).toBe('/rank_icons/caster.png')
    expect(image.className).toContain('pixelated')
    expect(image.className).toContain('h-4.5')
    expect(image.className).toContain('max-w-full')
    expect(screen.queryByText('Caster')).toBeNull()
  })

  it('shows the coloured text tag when the shop has no image for the group', async () => {
    renderMark('archmage', 'Archmage', '#9B7BFF')

    const tag = await screen.findByText('Archmage')
    expect(tag.style.color).toBe('rgb(155, 123, 255)')
    await waitFor(() => expect(screen.queryByRole('img')).toBeNull())
  })

  it('shows the text tag while the shop list is loading', () => {
    renderMark('caster', 'Caster', '#A13FD6', () => new Promise(() => {}))

    expect(screen.getByText('Caster')).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('falls back to the text tag when the image does not load', async () => {
    renderMark('caster', 'Caster', '#A13FD6')

    fireEvent.error(await screen.findByRole('img', { name: 'Caster' }))

    expect(screen.getByText('Caster')).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
  })
})

describe('the staff-log kinds', () => {
  it('each kind has its tone: the e-mail and rune changes gold, a deleted rank red, the others neutral', () => {
    expect(kindOf('email_changed')).toEqual({ action: 'email_changed', label: 'E-mail csere', tone: 'gold' })
    expect(kindOf('runes_changed')).toEqual({ action: 'runes_changed', label: 'Rúna', tone: 'gold' })
    expect(kindOf('rank_deleted').tone).toBe('danger')
    for (const kind of LOG_KINDS.filter((entry) => !['email_changed', 'runes_changed', 'rank_deleted'].includes(entry.action))) {
      expect(kind.tone).toBe('neutral')
    }
  })

  it('an action it does not know is neutral, labelled with its own name', () => {
    expect(kindOf('rank_given')).toEqual({ action: 'rank_given', label: 'rank_given', tone: 'neutral' })
  })
})

describe('a staff-log row', () => {
  const NOW = new Date('2026-12-03T12:00:00Z')

  function action(overrides: Partial<ManagementAction>): ManagementAction {
    return {
      id: 1,
      action: 'email_changed',
      manager: { name: 'PatrikT', email: 'boss@example.com' },
      target: { name: 'PatrikT2', type: 'player' },
      old_value: 'pelda2@example.com',
      new_value: 'pelda3@example.com',
      created_at: '2026-12-03T11:56:00Z',
      ...overrides,
    }
  }

  function renderRow(row: ReactNode) {
    installFakeBackend({
      'GET /ranks': () => ({ status: 200, data: { data: [shopRank('caster', 'Caster', '/rank_icons/caster.png')] } }),
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>{row}</MemoryRouter>
      </QueryClientProvider>,
    )
  }

  it("shows the manager, the kind, the player linking to its page, today's time and both values", () => {
    renderRow(<ActionRow action={action({})} now={NOW} />)

    expect(screen.getByText('PatrikT')).toBeTruthy()
    expect(screen.getByText('E-mail csere').className).toContain('text-primary')
    expect(screen.getByRole('link', { name: 'PatrikT2' }).getAttribute('href')).toBe('/management/jatekosok/PatrikT2')
    // 12:56 in Budapest on the server's today.
    expect(screen.getByText('Ma 12:56').tagName).toBe('TIME')
    expect(screen.getByText('pelda3@example.com').className).toContain('text-foreground')
    expect(screen.getByText(/pelda2@example\.com/).className).toContain('text-muted-foreground')
    expect(document.querySelector('[data-slot="action-values"]')?.textContent).toBe('pelda2@example.com → pelda3@example.com')
  })

  it("an earlier day's entry shows its day; under a day band only the clock", () => {
    renderRow(
      <>
        <ActionRow action={action({ id: 1, created_at: '2026-11-26T09:48:00Z' })} now={NOW} />
        <ActionRow action={action({ id: 2, created_at: '2026-11-26T09:47:00Z' })} now={NOW} look={{ clockOnly: true }} />
      </>,
    )

    expect(screen.getByText('nov. 26. 10:48')).toBeTruthy()
    expect(screen.getByText('10:47')).toBeTruthy()
  })

  it("a rank's prefix image sits in the link to its page, named by the rank", async () => {
    const gif = action({ action: 'rank_gif_changed', target: { name: 'caster', type: 'rank' }, old_value: null, new_value: null })
    renderRow(<ActionRow action={gif} now={NOW} />)

    const image = await screen.findByRole('img', { name: 'Caster' })
    const link = screen.getByRole('link', { name: 'Caster' })
    expect(link.contains(image)).toBe(true)
    expect(link.getAttribute('href')).toBe('/management/gazdasag/rangok/caster')
    // No values, no line under the row.
    expect(document.querySelector('[data-slot="action-values"]')).toBeNull()
  })

  it('a deleted rank is plain text, and its one value shows plainly', () => {
    renderRow(
      <ActionRow
        action={action({ action: 'rank_deleted', target: { name: 'sage', type: 'rank' }, old_value: 'Sage', new_value: null })}
        now={NOW}
      />,
    )

    expect(screen.getByText('Rang törölve').className).toContain('text-danger')
    expect(screen.getByText('sage')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('Sage')).toBeTruthy()
  })

  it('an empty old value counts as none: the new one shows plainly', () => {
    renderRow(<ActionRow action={action({ old_value: '', new_value: 'x' })} now={NOW} />)

    expect(document.querySelector('[data-slot="action-values"]')?.textContent).toBe('x')
  })

  it("the player's own history leaves the target out", () => {
    renderRow(<ActionRow action={action({})} now={NOW} look={{ hideTarget: true }} />)

    expect(screen.queryByText('PatrikT2')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('E-mail csere')).toBeTruthy()
  })
})

it('the popup and the confirm dialog share one title class', () => {
  expect(dialogTitleClass).toBe('font-heading text-xl font-bold wrap-anywhere')
  render(
    <>
      <PopupDialog title="Előnézet" open onOpenChange={() => {}}>
        <p>Tartalom</p>
      </PopupDialog>
      <ConfirmDialog open onClose={() => {}} title="Biztosan?" action="Törlés" pending={false} onConfirm={() => {}} />
    </>,
  )

  for (const name of ['Előnézet', 'Biztosan?']) {
    const classes = screen.getByText(name).className
    for (const cls of dialogTitleClass.split(' ')) expect(classes).toContain(cls)
  }
})

it('the confirm dialog buttons wear the site button shapes, not the pill', () => {
  const { rerender } = render(
    <ConfirmDialog open onClose={() => {}} title="Biztosan?" action="Törlés" pending={false} onConfirm={() => {}} />,
  )
  const cancel = screen.getByRole('button', { name: 'Mégse' })
  expect(cancel.className).toContain('rounded-[10px]')
  expect(cancel.className).toContain('bg-raised')
  const gold = screen.getByRole('button', { name: 'Törlés' })
  expect(gold.className).toContain('bg-primary')
  expect(gold.className).toContain('rounded-[10px]')
  expect(gold.className).not.toContain('rounded-full')

  rerender(<ConfirmDialog open onClose={() => {}} title="Biztosan?" action="Törlés" danger pending={false} onConfirm={() => {}} />)
  const danger = screen.getByRole('button', { name: 'Törlés' })
  expect(danger.className).toContain('text-danger')
  expect(danger.className).not.toContain('bg-primary')
  expect(danger.className).not.toContain('rounded-full')
})
