import { readdirSync } from 'node:fs'
import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

/** Which way imports may go: lib and config <- hooks <- components <- features <- App. */
const mayNotImport = (folders) => ({
  '@typescript-eslint/no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          // By the folder's name alone, so a relative path (../../features/...) is caught like the @/ one.
          group: folders.map((folder) => `**/${folder}/**`),
          message: 'Imports go one way: lib, config <- hooks <- components <- features <- App (README, Layout).',
        },
      ],
    },
  ],
})

/**
 * Which other features a feature may use. A new folder starts with none: a new link between two features is a decision,
 * and what several of them need usually belongs in components/app, hooks or lib.
 */
const MAY_USE = {
  account: ['auth', 'management'],
  app: ['auth', 'management'],
  auth: ['home', 'legal'],
  home: ['auth', 'players'],
  legal: [],
  management: ['auth', 'players', 'ranks'],
  players: ['auth', 'home'],
  ranks: ['auth', 'home', 'runes'],
  runes: ['auth', 'home', 'players', 'ranks'],
}

const features = readdirSync(new URL('./src/features', import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

/** `../` is refused as well: it would leave the feature's folder unseen (inside management a file may go one folder up). */
const onlyItsFeatures = (feature) => ({
  files: [`src/features/${feature}/**`],
  ignores: tests,
  rules: {
    '@typescript-eslint/no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: `features/(?!(${[feature, ...(MAY_USE[feature] ?? [])].join('|')})(/|$))|^${feature === 'management' ? '\\.\\./' : ''}\\.\\./`,
            message: `features/${feature} may not use this feature: share the code (components/app, hooks, lib), or add the link to MAY_USE in eslint.config.js.`,
          },
        ],
      },
    ],
  },
})

const tests = ['src/**/__tests__/**', 'src/test/**']

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // shadcn components export their variant helpers next to the component.
    files: ['src/components/ui/**/*.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  { files: ['src/lib/**', 'src/config/**'], ignores: tests, rules: mayNotImport(['hooks', 'components', 'features']) },
  { files: ['src/hooks/**'], ignores: tests, rules: mayNotImport(['components', 'features']) },
  { files: ['src/components/**'], ignores: tests, rules: mayNotImport(['features']) },
  ...features.map(onlyItsFeatures),
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [...tests, 'src/lib/budapest.ts', 'src/config/nav.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "MemberExpression[object.name='Intl'][property.name='DateTimeFormat'], CallExpression[callee.property.name=/^toLocale(Date|Time)String$/]",
          message: "Dates are written by lib/budapest.ts: the server's days, one look.",
        },
        {
          // Written out ('/rangok') or built (`/rangok/${group}`).
          selector:
            ':matches(Literal[value=/^\\u002F(beallitasok|runak|rangok|jatekosok)(\\u002F|$)/], TemplateElement:first-child[value.raw=/^\\u002F(beallitasok|runak|rangok|jatekosok)(\\u002F|$)/])',
          message: 'The pages\' addresses are in config/nav.ts (PAGES).',
        },
      ],
    },
  },
])
