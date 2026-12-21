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

/** The page of the legal texts (features/legal); each text is a section of it. */
export const LEGAL_PATH = '/jogi'

/**
 * The legal pages: their own list, not looked up by the footer column's visible title,
 * so renaming "Jogi" cannot drop them from the logged-in footer.
 */
const legalLinks = [
  { label: 'ÁSZF', href: `${LEGAL_PATH}#aszf`, icon: faFileContract },
  { label: 'Adatkezelési tájékoztató', href: `${LEGAL_PATH}#adatkezeles`, icon: faUserLock },
  { label: 'Impresszum', href: `${LEGAL_PATH}#impresszum`, icon: faCircleInfo },
]

const discordInviteUrl = 'https://dc.runeempire.net'

/**
 * Site-wide content: server info, footer links and the auth background.
 * Links are '#' until their pages exist.
 */
export const site = {
  /** This website, in the page titles. */
  name: 'RuneCenter',
  /** The Minecraft server, on the logo, in the footers and on the Discord card. */
  serverName: 'RuneEmpire',
  tagline: 'Magyar survival szerver, ahol a birodalmadat te építed fel.',
  /** The Discord server's own address: it leads to the current invite, so a new invite needs no change here. */
  discordInviteUrl,

  /** Where players can write to the team; null hides the e-mail button on the error page. */
  contactEmail: null as string | null,

  /**
   * Who runs the site: named in the imprint and the privacy notice. Null is not known yet and shows as [kitöltendő].
   * `registration` and `taxNumber` belong to a business: a private person has none, and their lines are then left out.
   */
  operator: {
    name: null as string | null,
    address: null as string | null,
    /** The authority that registered the business, and the number it gave. */
    registration: null as string | null,
    taxNumber: null as string | null,
    /** The hosting company: name, address and e-mail in one line. */
    host: null as string | null,
  },

  /** The game server's address, for a later "copy the server IP" button; null until it is decided (nothing reads it yet). */
  serverAddress: null as string | null,

  logoUrl: '/RuneLogo.webp',

  /**
   * The Hungarian of Mojang's required "Not an official Minecraft product. Not approved by or associated with Mojang or
   * Microsoft.": under both footers. Keep its meaning when rewording.
   */
  minecraftNotice: 'Nem hivatalos Minecraft-termék. Nem a Mojang vagy a Microsoft hagyta jóvá, és nem áll kapcsolatban velük.',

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
