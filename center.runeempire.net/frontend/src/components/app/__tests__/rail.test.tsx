/**
 * The icon rail (spec 2026-12-03-icon-rail-design.md): every item is named by its label for the keyboard and screen
 * readers, a group opens only on a click, its panel never stops on a page that is not built yet, and a page change from
 * anywhere (a row followed, a link on the page, Back) closes an open panel or menu for good.
 */
import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import { faClockRotateLeft, faCoins, faHatWizard } from '@fortawesome/free-solid-svg-icons'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { focusRing } from '@/components/app/interactive'
import { Rail, RailGroup, RailLink, RailLogo, RailMenu, railMenuRow } from '@/components/app/Rail'
import { isActive, isNavGroup, NAV, type NavGroupItem, type NavLinkItem } from '@/features/app/nav'
import { stubBrowserApis } from '@/test/fakeBackend'

const RANKS: NavLinkItem = { label: 'Rangok', icon: faHatWizard, to: '/rangok' }

/** NAV's own Rúnák: Átutalás and Napló are both coming soon. */
const RUNES = NAV.find(isNavGroup)!

/** A Rúnák whose Napló is built, so a row of its panel is a real link. */
const BUILT_RUNES: NavGroupItem = {
  label: 'Rúnák',
  icon: faCoins,
  to: '/runak',
  children: [{ label: 'Napló', icon: faClockRotateLeft, to: '/runak/naplo' }],
}

/** Whether the element carries the site's keyboard focus ring (components/app/interactive.ts focusRing). */
function hasFocusRing(element: Element | null) {
  return focusRing.split(' ').every((name) => element?.classList.contains(name))
}

/** Lets a hover delay (the tooltip's 300 ms, a menu's own) run out. */
async function waitPastHoverDelay() {
  await act(() => new Promise((resolve) => setTimeout(resolve, 400)))
}

/** The rail's items, marked by the address as the frames will mark them. */
function Items({ group }: { group: NavGroupItem }) {
  const { pathname } = useLocation()
  return (
    <>
      <RailLink item={RANKS} current={isActive(RANKS, pathname)} />
      <RailGroup item={group} current={isActive(group, pathname)} />
    </>
  )
}

/** Stand-ins for a link on the page and the browser's Back, outside the rail; and the address, printed. */
function Page() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate('/rangok')}>
        máshova
      </button>
      <button type="button" onClick={() => navigate(-1)}>
        vissza
      </button>
      <p data-testid="where">{pathname}</p>
    </>
  )
}

function renderRail({ group = RUNES, at = '/' }: { group?: NavGroupItem; at?: string } = {}) {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Rail
        label="Főmenü"
        logo={<RailLogo to="/" />}
        footer={
          <RailMenu label="Fiók menü" trigger={<span className="size-13" />}>
            <MenuPrimitive.LinkItem closeOnClick render={<Link to="/beallitasok" />} className={railMenuRow}>
              Beállítások
            </MenuPrimitive.LinkItem>
          </RailMenu>
        }
      >
        <Items group={group} />
      </Rail>
      <Page />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  stubBrowserApis()
})

afterEach(() => {
  cleanup()
})

it('a link is named by its label and marks the open page', () => {
  renderRail({ at: '/rangok' })
  const link = screen.getByRole('link', { name: 'Rangok' })
  expect(link.getAttribute('href')).toBe('/rangok')
  expect(link.getAttribute('aria-current')).toBe('page')
  expect(link.hasAttribute('data-current')).toBe(true)
  expect(link.textContent).toBe('') // icon only; the tooltip is portalled, not inside
})

it('shows the label on keyboard focus', async () => {
  renderRail()
  act(() => screen.getByRole('link', { name: 'Rangok' }).focus())
  expect(await screen.findByText('Rangok')).toBeTruthy() // the tooltip's text
})

it('a group opens on click, not on hover', async () => {
  renderRail()
  const runes = screen.getByRole('button', { name: 'Rúnák' })
  fireEvent.mouseEnter(runes)
  fireEvent.pointerEnter(runes)
  await waitPastHoverDelay()
  expect(screen.queryByRole('menu')).toBeNull()
  fireEvent.click(runes)
  const panel = await screen.findByRole('menu')
  expect(within(panel).getByRole('menuitem', { name: 'Rúnák' }).getAttribute('href')).toBe('/runak')
})

it('arrow keys skip coming-soon rows', async () => {
  renderRail()
  fireEvent.click(screen.getByRole('button', { name: 'Rúnák' }))
  const panel = await screen.findByRole('menu')
  expect(within(panel).getByText('Átutalás').closest('a')).toBeNull()
  expect(within(panel).getAllByText('Hamarosan')).toHaveLength(2)
  // The focus goes to the title link on open, and ArrowDown does not move it onto a row that cannot be opened.
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Rúnák'))
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
  expect(document.activeElement?.textContent).toBe('Rúnák')
})

it('a keyboard user sees the gold focus ring on the panel rows', async () => {
  renderRail({ group: BUILT_RUNES })
  fireEvent.click(screen.getByRole('button', { name: 'Rúnák' }))
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Rúnák'))
  expect(hasFocusRing(document.activeElement)).toBe(true)
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Napló'))
  expect(hasFocusRing(document.activeElement)).toBe(true)
})

it('Escape closes the panel and returns the focus to the icon', async () => {
  renderRail()
  const runes = screen.getByRole('button', { name: 'Rúnák' })
  fireEvent.click(runes)
  const panel = await screen.findByRole('menu')
  // The focus must have gone into the panel first, or the last line proves nothing.
  await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true))
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  expect(document.activeElement).toBe(runes)
})

it('a press outside the panel closes it and returns the focus to the icon', async () => {
  renderRail()
  const runes = screen.getByRole('button', { name: 'Rúnák' })
  fireEvent.click(runes)
  const panel = await screen.findByRole('menu')
  await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true))
  // Base UI's outside press ("sloppy") dismisses on the pointer's down; the mouse events and the click follow it.
  const outside = screen.getByTestId('where')
  fireEvent.pointerDown(outside)
  fireEvent.mouseDown(outside)
  fireEvent.pointerUp(outside)
  fireEvent.mouseUp(outside)
  fireEvent.click(outside)
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(runes))
})

it('following a page closes the panel', async () => {
  renderRail({ group: BUILT_RUNES })
  fireEvent.click(screen.getByRole('button', { name: 'Rúnák' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Napló' }))
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  expect(screen.getByTestId('where').textContent).toBe('/runak/naplo')
})

it('a page change from elsewhere closes the panel', async () => {
  renderRail()
  fireEvent.click(screen.getByRole('button', { name: 'Rúnák' }))
  await screen.findByRole('menu')
  fireEvent.click(screen.getByRole('button', { name: 'máshova' }))
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  expect(screen.getByTestId('where').textContent).toBe('/rangok')
})

it('Back to the page a panel was opened on does not open it again', async () => {
  renderRail()
  fireEvent.click(screen.getByRole('button', { name: 'Rúnák' }))
  await screen.findByRole('menu')
  fireEvent.click(screen.getByRole('button', { name: 'máshova' }))
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  fireEvent.click(screen.getByRole('button', { name: 'vissza' }))
  await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/'))
  expect(screen.queryByRole('menu')).toBeNull()
})

it('the bottom menu closes on a page change too', async () => {
  renderRail()
  fireEvent.click(screen.getByRole('button', { name: 'Fiók menü' }))
  const menu = await screen.findByRole('menu')
  // A bottom menu's rows (railMenuRow) carry the gold focus ring too.
  expect(hasFocusRing(within(menu).getByRole('menuitem', { name: 'Beállítások' }))).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'máshova', hidden: true }))
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  expect(screen.getByTestId('where').textContent).toBe('/rangok')
})

it('the tooltip hides while the panel is open', async () => {
  renderRail()
  const runes = screen.getByRole('button', { name: 'Rúnák' })
  act(() => runes.focus())
  expect(await screen.findByText('Rúnák')).toBeTruthy()
  fireEvent.click(runes)
  const panel = await screen.findByRole('menu')
  // The only "Rúnák" text left is the panel's title.
  await waitFor(() => expect(screen.getAllByText('Rúnák').every((node) => panel.contains(node))).toBe(true))
  // Back on the icon while the panel stays open (the focus moving in closed the label anyway): still no label over it.
  act(() => runes.focus())
  fireEvent.pointerEnter(runes)
  fireEvent.mouseEnter(runes)
  await waitPastHoverDelay()
  expect(screen.getByRole('menu')).toBe(panel)
  expect(screen.getAllByText('Rúnák').every((node) => panel.contains(node))).toBe(true)
})

it('the Management logo is not a link; the player logo leads home', () => {
  const { rerender } = render(
    <MemoryRouter>
      <RailLogo />
    </MemoryRouter>,
  )
  expect(screen.queryByRole('link', { name: 'RuneEmpire' })).toBeNull()
  rerender(
    <MemoryRouter>
      <RailLogo to="/" />
    </MemoryRouter>,
  )
  expect(screen.getByRole('link', { name: 'RuneEmpire' }).getAttribute('href')).toBe('/')
})
