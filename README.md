# Routstr Frontend

## Overview

Routstr is a decentralized LLM routing marketplace powered by Nostr and Bitcoin. This repository contains the Next.js app (App Router) that provides the UI for browsing providers/models, interacting with models via an OpenAI-compatible API, and handling Cashu/Lightning flows.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4, `tailwind-merge`
- **UI Primitives**: Radix UI, Lucide icons
- **Protocols**: `nostr-tools` (NIP-07, signing, relays)
- **Payments**: `@cashu/cashu-ts`
- **Data Viz**: `react-globe.gl`, `three`, `cobe`

## Getting Started

### Requirements

- Node.js ≥ 18.18 (20 LTS recommended)
- npm ≥ 9

### Quickstart

```bash
npm install
npm run dev
# open http://localhost:3000
```

### Scripts

- `npm run dev` — Start the dev server (Turbopack)
- `npm run build` — Build for production
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint

## Project Structure

```text
app/                 # App Router pages and routes
  models/            # Model listing and detail routes
  providers/         # Provider listing and detail routes
  roadmap/           # Roadmap page
components/          # UI and feature components (incl. ui/ primitives)
lib/                 # Helpers (nostr, utils, filters)
utils/               # Domain utilities (cashu, nip60, storage)
context/             # React contexts (e.g., NostrContext)
```

## Configuration & Environment

- No required environment variables for local development are currently used by the app.
- Images from Twitter domains are allowed via `next.config.ts` (`pbs.twimg.com`). If you fetch images from other domains, add them there.

## Styling

- Tailwind CSS v4 using `@tailwindcss/postcss` config. Global styles live in `app/globals.css`.

## Agent readiness

The site is written to be read and acted on by AI agents as well as people:

- **JSON-LD** (`lib/structured-data.ts`, rendered server-side from `components/StructuredData.tsx`): one `@graph` per page with `Organization`, `ContactPoint`, `OpeningHoursSpecification`, `AggregateRating` (an editorial count of the public endorsements the site quotes), `Service` + `Offer` for each thing Routstr sells, a `ReserveAction` for the booking entry point, and a `FAQPage` on the pages that show the questions.
- **`/book`** (`app/book/page.tsx`, `components/book/Book.tsx`): the self-serve way in — pick a node and an amount, pay a Lightning invoice, take the key. No account and nothing to wait for.
- **`/llms.txt` and `/llms-full.txt`** (`lib/markdown-content.ts`): the site as a curated markdown index, and every page's text in one file.
- **`/robots.txt`** (`app/robots.ts`): a sitemap directive plus an explicit group for each named AI crawler.
- **`/sitemap.xml`** (`app/sitemap.ts`): the editorial pages, each blog post, and every markdown twin.
- **Markdown for agents** (`app/md/[[...path]]/route.ts`, rewrite in `next.config.ts`): each page answers `Accept: text/markdown` with its markdown at the same URL (`Vary: Accept`), and has a twin at `/md/<path>.md` for clients that cannot negotiate. The home page's twin is `/md/index.md`.

Prices in the schema and in the markdown are read from the live nodes at build time (`lib/market-facts.ts`). If no node answers, they say so rather than quoting a stale number, and the build still succeeds.

Run the tests with `node --test tests/*.test.mjs`; `tests/agent-readiness.test.mjs` covers the builders above.

## Deployment

This app is configured for static export (client-only runtime) via:

- `next.config.ts` → `output: "export"`
- production build output directory: `out/`

### Cloudflare Pages

Use these settings in Cloudflare Pages:

- Framework preset: `Next.js (static export)` or `None`
- Build command: `npm run build`
- Build output directory: `out`

### Notes

- Dynamic detail routes (`/models/[...modelId]`, `/providers/[id]`, `/blog/[slug]`) are pre-rendered at build time using `generateStaticParams`.
- For full model/provider detail page generation, the build environment needs outbound access to your provider/model sources (for example `api.routstr.com`).

Build locally:

```bash
npm run build
```

## Contributing

Please check the Issues tab and coordinate work via the project board: [github.com/orgs/Routstr/projects/1](https://github.com/orgs/Routstr/projects/1). Happy contributing!

## License

MIT — see [LICENSE](LICENSE).
