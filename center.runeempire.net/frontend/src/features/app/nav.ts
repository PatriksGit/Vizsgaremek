import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import {
  faClockRotateLeft,
  faCoins,
  faGear,
  faHatWizard,
  faHouse,
  faRightLeft,
  faStore,
  faTableCellsLarge,
  faUsers,
  faUserTie,
} from '@fortawesome/free-solid-svg-icons'
import { matchPath } from 'react-router'

export type NavLinkItem = {
  label: string
  /** A solid Font Awesome icon: the menu's one icon family (owner, 2026-11-13). */
  icon: IconDefinition
  to: string
  /** The faint line under the label on its group's page (SectionPage). */
  description?: string
  /** Not built yet: shown faded, not clickable, marked "Hamarosan" (only a group's pages use it). */
  comingSoon?: true
}

export type NavItem = NavLinkItem & {
  /** A group on the rail that opens a panel of these pages; on the phone tab bar the item links to its own `to`. */
  children?: NavLinkItem[]
}

/** A menu item that opens to its pages (today only Rúnák). */
export type NavGroupItem = NavItem & { children: NavLinkItem[] }

/** Whether the item is a group, so a `NAV.map` can hand it to the group's own piece without a cast. */
export function isNavGroup(item: NavItem): item is NavGroupItem {
  return item.children !== undefined
}

/**
 * The account settings: in the account menu under the player's head at the bottom of the rail (the row with the gear),
 * on phones the tab bar's last tab (with the player's head, not the icon).
 */
export const ACCOUNT_NAV: NavLinkItem = { label: 'Fiók', icon: faGear, to: '/beallitasok' }

/**
 * The way into Management (owner, 2026-11-23: faUserTie): only for can_manage, in the rail's account menu
 * above Beállítások, on phones a row on Beállítások. Both links ask first (management/api.ts useOpenManagement).
 * Its pages have their own frame (ManagementFrame), not the app's layout.
 */
export const MANAGEMENT_NAV: NavLinkItem = { label: 'Management', icon: faUserTie, to: '/management' }

/** The management pages (owner, 2026-11-26; 2026-12-01 the Áttekintés): App.tsx's routes and the frame's menu. */
export const MANAGEMENT_PAGES = {
  overview: MANAGEMENT_NAV.to,
  players: `${MANAGEMENT_NAV.to}/jatekosok`,
  log: `${MANAGEMENT_NAV.to}/naplo`,
  economy: `${MANAGEMENT_NAV.to}/gazdasag`,
  newRank: `${MANAGEMENT_NAV.to}/gazdasag/uj-rang`,
} as const

/** The path segment under Gazdaság that holds one rank's page: written once, for managementRankPage and the route. */
export const MANAGEMENT_RANKS_SEGMENT = 'rangok'

/** One player's page in Management; a name is only [A-Za-z0-9_], so it needs no encoding. */
export function managementPlayerPage(name: string) {
  return `${MANAGEMENT_PAGES.players}/${name}`
}

/** One rank's edit page; the group may hold + or ., so it is encoded. */
export function managementRankPage(group: string) {
  return `${MANAGEMENT_PAGES.economy}/${MANAGEMENT_RANKS_SEGMENT}/${encodeURIComponent(group)}`
}

/**
 * The logged-in pages: the one list the rail and the phone tab bar are
 * both built from. For now only these (owner, 2026-11-13): the runes with
 * sending and their log, the ranks, and the players. No rune buying for real
 * money (owner, 2026-11-22): it needs a company, so it is out of the exam and
 * hidden until then.
 */
export const NAV: NavItem[] = [
  { label: 'Főoldal', icon: faHouse, to: '/' },
  {
    label: 'Rúnák',
    // The coin is the runes' icon everywhere on the site (owner, 2026-11-13).
    icon: faCoins,
    to: '/runak',
    children: [
      {
        label: 'Átutalás',
        icon: faRightLeft,
        to: '/runak/atutalas',
        description: 'Rúnák küldése egy másik játékosnak',
        comingSoon: true,
      },
      { label: 'Napló', icon: faClockRotateLeft, to: '/runak/naplo', description: 'Hova mentek a rúnáid', comingSoon: true },
    ],
  },
  { label: 'Rangok', icon: faHatWizard, to: '/rangok' },
  { label: 'Játékosok', icon: faUsers, to: '/jatekosok' },
]

/**
 * The Management frame's menu (owner, 2026-12-01, the redesign's canvas order): the desktop rail and the phone
 * top bar's panel are both built from it.
 */
export const MANAGEMENT_FRAME_NAV: NavLinkItem[] = [
  { label: 'Áttekintés', icon: faTableCellsLarge, to: MANAGEMENT_PAGES.overview },
  { label: 'Játékosok', icon: faUsers, to: MANAGEMENT_PAGES.players },
  { label: 'Gazdaság', icon: faStore, to: MANAGEMENT_PAGES.economy },
  { label: 'Napló', icon: faClockRotateLeft, to: MANAGEMENT_PAGES.log },
]

/** The phone tab bar, five tabs in thumb reach: every menu item, then the account. */
export const TAB_NAV: NavItem[] = [...NAV, ACCOUNT_NAV]

/** Whether the address is this page, matched as the router does (any case, a trailing slash allowed). */
export function isPage(to: string, pathname: string) {
  return matchPath(to, pathname) !== null
}

/** Whether the address is a page under this one, such as a player's profile under /jatekosok. The overview has none. */
function isUnder(to: string, pathname: string) {
  return to !== '/' && matchPath({ path: to, end: false }, pathname) !== null
}

/** Whether the current page is this item or a page under it (a group's pages live under the group's path). */
export function isActive(item: NavItem, pathname: string) {
  return isPage(item.to, pathname) || isUnder(item.to, pathname)
}

/**
 * Whether the page is the one the account menu leads to: Beállítások. Marks the rail's player head and the phone Fiók tab
 * (review 2026-11-23 app-shell K3). Management is not here any more: its pages have their own frame, without the app menu.
 */
export function isAccountArea(pathname: string) {
  return isPage(ACCOUNT_NAV.to, pathname)
}

/**
 * Whether a row of the Management frame's menu is the open page: Áttekintés only on its own page (every other page is
 * under it), the others on their page and every page under it (a player's, a rank's or the new rank page).
 */
export function isManagementNavActive(item: NavLinkItem, pathname: string) {
  if (item.to === MANAGEMENT_PAGES.overview) return isPage(item.to, pathname)
  return isActive(item, pathname)
}
