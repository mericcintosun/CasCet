# CasCet website

The public site of CasCet (`@cascet/dashboard`): four pages, each in English and Turkish.

| Page | English | Turkish |
| --- | --- | --- |
| Home | `/` | `/tr` |
| Set spending limits | `/connect` | `/tr/connect` |
| Paid tools and live status | `/tools` | `/tr/tools` |
| For sellers | `/sell` | `/tr/sell` |

Built with Next.js 15 (App Router), React 19, Tailwind 3, shadcn/ui on Radix, motion and next-themes.

## Scripts

Run them from the repository root (Node 22 or newer, pnpm 10):

```sh
pnpm install
pnpm --filter @cascet/core build            # once: the site imports the built package
pnpm --filter @cascet/dashboard dev         # http://localhost:3939
pnpm --filter @cascet/dashboard build       # production build
pnpm --filter @cascet/dashboard start       # serves the build on port 3939
pnpm --filter @cascet/dashboard typecheck
pnpm --filter @cascet/dashboard test        # every lib/**/*.test.ts
```

## Structure

```text
app/                    routes only: a page reads its language, builds a view in lib/ and renders sections
  [lang]/               the four pages, the 404 page and the layout
  api/                  JSON only: status (the live report on /tools) and the receipt feed (ingest, state, stream)
components/
  ui/                   shadcn/ui primitives, nothing else
  motion/               motion primitives (Reveal, Spotlight, NumberTicker, ...)
  site/                 the chrome: header, footer, navigation, command palette, theme
  shared/               pieces more than one page uses (page header, links, copy button, glossary terms)
  i18n/                 the language provider, the language switch and rich text
  pages/<page>/         one section per file; a large section is a folder with an index.ts
lib/
  home/ connect/ tools/ sell/     the view and the logic of each page
  site/ shared/ gateways/ status/ casper/ api/ flow/ playground/ motion/    one folder per domain
  i18n/                 the dictionaries (en/, tr/), routing and metadata
  fixtures/             saved copies of live documents, for tests
  utils.ts              class names and short hex
public/                 brand assets and media
scripts/                asset scripts; the build never runs them
middleware.ts           serves English without a prefix and answers unknown paths with the 404 page
next.config.mjs         security headers, the media cache rule and the redirects of retired routes
```

Rules the tests enforce:

- Logic lives in `lib/`, and each test sits next to its module (`view.ts`, `view.test.ts`). Components hold markup,
  state and nothing a test would need to reach.
- Every visible string comes from `lib/i18n`. `lib/i18n/no-hardcoded-text.test.ts` scans `app/` and every component
  folder except `components/ui`.
- A client component never imports a dictionary: it gets its strings as props or from `I18nProvider`.
- Tailwind scans `app/` and `components/` only, so class names never go in `lib/`.

## Add a dictionary key

1. Add the key to the English module in `lib/i18n/en/` (one module per page, plus `common`).
2. Add the same key to the Turkish module in `lib/i18n/tr/`. The two must have the same keys, array lengths,
   `{placeholders}` and `<tags>`; `lib/i18n/dictionaries.test.ts` checks it.
3. Read it where the page builds its view (`lib/<page>/`), or pass it down as a prop. Remove a key from both
   languages together when nothing reads it any more.

## Add a section

1. Write the component in `components/pages/<page>/`, one section per file. It takes its strings and data as props.
2. Render it from `app/[lang]/<page>/page.tsx`.
3. If other pages or the command palette link to it, give it an id and list the id in `PAGE_SECTIONS` of
   `lib/site/nav.ts`, with its name in `common.palette.sections`. Existing ids and redirects must keep working:
   links from outside point at them.

## Add a page

1. Add its path to `SITE_ROUTES` in `lib/site/constants.ts`. The middleware, the sitemap and the language
   alternates read that list; `lib/i18n/routes.test.ts` fails when a page and the list disagree.
2. Create `app/[lang]/<page>/page.tsx` with `export const dynamicParams = false;` and its metadata from
   `pageMetadata` (`lib/i18n/metadata.ts`).
3. Add `lib/i18n/en/<page>.ts` and `lib/i18n/tr/<page>.ts` and register both in `lib/i18n/dictionaries.ts`.
4. Put the page's view and logic in `lib/<page>/` with tests, and its sections in `components/pages/<page>/`.
5. In `lib/site/nav.ts`, list its sections under its path in `PAGE_SECTIONS` (the type asks for an entry per
   page) and link the page from the navigation (`PRODUCT_LINKS`, `PALETTE_PAGES`).

## Brand assets and media

- `public/brand/`: the logo mark and the app icons. `public/logo.png` and `public/logo.svg`: the logo. `/logo.png`
  is linked from outside the site (the MCP Registry listing in `registry/server.json` uses it as its icon), so its
  address must not change.
- `public/og.png` and `public/og-tr.png`: the link-preview images, one per language.
- `public/media/hero/`: the homepage clips, posters and stills. `public/media/sections/`: the section images.

Files under `public/media/` are served as immutable for a year. Never change one in place: a changed file gets a new
name, and the code that points at it is updated in the same commit.

### Regenerate the share images

```sh
pnpm --filter @cascet/dashboard exec node scripts/render-og.mjs
```

It writes `public/og.png` and `public/og-tr.png` from `public/media/sections/branches.webp` and
`public/brand/logo-mark.svg`. The headlines repeat the home hero: keep them in step with `lib/i18n/{en,tr}/home.ts`.

### Regenerate the hero video

```sh
cd apps/dashboard
node scripts/encode-hero-video.mjs --desktop <16:9 source.mp4> --phone <16:9 source.mp4>
```

It needs `ffmpeg` (with libx264 and libsvtav1) and `cwebp`. Each output in `public/media/hero/` carries a content
hash in its name, and the script prints the new names. Put them in `lib/home/hero-media.ts` (with the AV1 codec
string and bitrate, if they changed), delete the files they replace, and run the tests:
`lib/home/hero-media.test.ts` checks the names, the sizes and that every file exists.
