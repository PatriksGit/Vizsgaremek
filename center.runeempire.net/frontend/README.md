# RuneCenter — frontend

The website of the RuneEmpire Minecraft network: players register and log in
here with the same name and password they use in the game, and see their
overview (runes, playtime, login streak, rank, punishments, friends, their 3D
skin and who is on the Discord). It is a single-page app that talks only to the
Laravel REST API in `../backend`.

## Stack

- Vite 8, React 19, TypeScript (the build and type check run TypeScript 7 as `typescript-native`)
- Tailwind CSS 4, shadcn components on Base UI (`src/components/ui`)
- TanStack Query for server data, React Router for pages
- React Hook Form + Zod for forms, axios for HTTP
- Recharts (the weekly playtime chart), skinview3d (the 3D skin, loaded lazily)
- Vitest + Testing Library (jsdom) for tests

## Running it

```sh
npm ci
npm run dev        # http://localhost:5173
```

The dev server forwards `/api` to the backend on `http://localhost:8000`
(`vite.config.ts`), so the session and XSRF cookies stay on one origin, like in
production. Open the site as **localhost:5173**, not 127.0.0.1: the backend
(Sanctum) only gives that origin a session. Start the backend first
(see `../backend`).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type check, then the production build into `dist/` |
| `npm run typecheck` | Type check only |
| `npm run lint` | ESLint |
| `npm test` | All tests once (Vitest, jsdom) |
| `npm run preview` | Serves the production build locally |

## Layout

```
src/
  App.tsx              routes, the session check before any page shows
  queryClient.ts       TanStack Query defaults; a 401 forgets the account (the guard sends to /login)
  config/              site.ts: site texts and links; nav.ts: every page's address and the menus
  lib/                 app-wide helpers without UI: api.ts (the axios client: CSRF cookie, one retry on 419,
                       Hungarian error messages, the server clock), resource.ts (reading and sending its data),
                       budapest.ts (the server's days and formats), applyApiError.ts and toastError.ts (where an
                       error shows), runeAmount.ts, motion.ts, focus.ts, ...
  hooks/               shared React hooks (useHere, useLastError, useCountUp, useMediaQuery, ...)
  features/
    auth/              login, two-step registration, forgotten password; the login page's Discord headcount
    app/               the logged-in frame: icon rail, account menu (AccountMenu), phone tab bar
    home/              the overview: its cards and their data (api.ts)
    players/           the player search (/jatekosok) and profiles
    ranks/             the rank shop (/rangok): cards, the rank text, the purchase popup
    runes/             sending runes (/runak/atutalas) and the player's rune log (/runak/naplo)
    account/           account settings (Beállítások)
    legal/             the legal page (/jogi) and its texts (texts.ts), also shown in the registration form
    management/        the management page (/management): its entry and frame, and a folder per part:
      signIn/          the Google sign-in: the popup, the grant, the route guard
      overview/        Áttekintés: the numbers, the charts, the country map
      players/         the player list and one player's page
      log/             Napló: what the managers did
      ranks/           Gazdaság: the rank list and the rank editor
      shared/          what several of these use: cards, controls, dialogs, look.ts
  components/
    ui/                shadcn components (generated, lightly customised)
    app/               the site's own shared pieces (Panel, PlayerHead, EmptyState, LoadError, ...)
  test/                test helpers: a fake backend for axios, the whole app at an address (app.tsx), signed-in players
                       and managers, forms filled in
```

Imports go one way: `lib`, `config` <- `hooks` <- `components` <- `features` <- `App.tsx`. ESLint
stops the other direction, a date formatter outside `lib/budapest.ts`, and the player pages' addresses
(/beallitasok, /runak, /rangok, /jatekosok) written by hand. Which feature may use which other one is the `MAY_USE`
table in `eslint.config.js`; a new feature starts with none.

Tests sit next to the code in `__tests__` folders, all of management's in `features/management/__tests__`. They render the real
components and fake only the API, so they read like what a player does:
`src/features/auth/__tests__/double-submit.test.tsx`, for example, clicks
"Belépés" twice and checks that only one login request goes out.

## Conventions

- Every user-facing text is Hungarian; code, comments and docs are English.
- While data loads, a shimmering skeleton stands in its place; when it cannot
  be loaded, a dash (`—`).
- The overview's days and weeks are Budapest days, as the game's playtime
  plugin counts them, whatever the visitor's time zone.
