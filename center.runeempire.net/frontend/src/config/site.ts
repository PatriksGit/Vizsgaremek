import { faDiscord, faTiktok, faYoutube } from '@fortawesome/free-brands-svg-icons'
import {
  faCircleInfo,
  faComments,
  faCompass,
  faFileContract,
  faGamepad,
  faScroll,
  faTrophy,
  faUserLock,
  faUsers,
} from '@fortawesome/free-solid-svg-icons'

/**
 * The legal pages: their own list, not looked up by the footer column's visible title,
 * so renaming "Jogi" cannot drop them from the logged-in footer (review 2026-11-23 app-shell K7).
 */
const legalLinks = [
  { label: 'ÁSZF', href: '#', icon: faFileContract },
  { label: 'Adatkezelési tájékoztató', href: '#', icon: faUserLock },
  { label: 'Impresszum', href: '#', icon: faCircleInfo },
]

const discordInviteUrl = 'https://discord.com/invite/dJg46dtc'

/** A footer link's address; one that leads to another site opens in a new tab. '#' (no page yet) stays a plain link. */
export function externalLink(href: string) {
  return href.startsWith('https://') ? { href, target: '_blank', rel: 'noopener noreferrer' } : { href }
}

/**
 * Site-wide content: server info, footer links and the auth background.
 * Placeholder values until the backend serves them; links are '#' until
 * their pages exist.
 */
export const site = {
  name: 'RuneEmpire',
  tagline: 'Magyar survival szerver, ahol a birodalmadat te építed fel.',
  /** A lasting invite to the Discord server, for when the widget (and its own invite) cannot be fetched. */
  discordInviteUrl,

  /** Where players can write to the team; null hides the e-mail button on the error page. */
  contactEmail: null as string | null,

  /** The game server's address, for a later "copy the server IP" button; null until it is decided (nothing reads it yet). */
  serverAddress: null as string | null,

  logoUrl: '/RuneLogo.webp',

  /**
   * The Hungarian of Mojang's required "Not an official Minecraft product. Not approved by or associated with Mojang or
   * Microsoft.": under both footers. Keep its meaning when rewording.
   */
  minecraftNotice: 'Nem hivatalos Minecraft termék. Nem a Mojang vagy a Microsoft hagyta jóvá, és nem áll kapcsolatban velük.',

  /** Shader screenshot from the server, behind the glass cards. */
  backgroundUrl: '/backgrounds/bg.webp',

  /**
   * What the login card's left panel tells a visitor about the server and the
   * Center. Only what is true today: planned features are named as coming.
   */
  centerIntro: [
    {
      icon: faUsers,
      title: 'Kik vagyunk?',
      text: 'Kis csapat vagyunk, 2024-ben kezdtük fejleszteni a szervert, és ha tehetjük, folyamatosan újítunk.',
    },
    {
      icon: faComments,
      title: 'Számít a véleményed',
      text: 'Odafigyelünk a játékosokra, és az újításokat a ti ötleteitek és visszajelzéseitek alapján tervezzük.',
    },
    {
      icon: faCompass,
      title: 'Mi az a Center?',
      text: 'A szerver weboldala: itt kezeled a fiókod, és itt látod, ki van fent a Discordon. Itt látod a statisztikáidat és a barátaidat is.',
    },
    {
      icon: faGamepad,
      title: 'Egy fiók mindenhez',
      text: 'A szerveren a /login paranccsal lépsz be, ugyanazzal a játékosnévvel és jelszóval, mint itt.',
    },
  ],

  footerLinks: [
    {
      title: 'Szerver',
      links: [
        { label: 'Ranglisták', href: '#', icon: faTrophy },
        { label: 'Szabályzat', href: '#', icon: faScroll },
      ],
    },
    { title: 'Jogi', links: legalLinks },
  ],

  /** The legal pages: the guest footer's Jogi column and the logged-in footer's line. */
  legalLinks,

  socialLinks: [
    { label: 'Discord', href: discordInviteUrl, icon: faDiscord },
    { label: 'YouTube', href: '#', icon: faYoutube },
    { label: 'TikTok', href: '#', icon: faTiktok },
  ],
}
