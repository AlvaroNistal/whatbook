# WhatBook

A catalogue of the children's books your family owns, in English and Spanish,
that learns what each child likes and recommends what to buy next.

## Layout

- `apps/web`: web app for phone and desktop (React + Vite)
- `apps/api`: API (Hono on Node)
- `packages/shared`: types used by both

## Develop

```sh
pnpm install
pnpm dev:api   # http://localhost:8787
pnpm dev:web   # http://localhost:5173, proxies /api to the API
pnpm typecheck
pnpm build
```

## Product decisions

- Spanish first, English second: the app opens in Spanish, and Spanish is listed first.
- First test audience: Spanish-speaking parents at a bilingual school.
- A *work* (the story) has one or more *editions* (language, publisher, ISBN, owned or not).

## Stages

1. Shell, navigation, design system, works and editions (done)
2. Family profiles and sample data with Book DNA
3. Book details, ISBN lookup, covers, shelves, reading status
4. Discover feed and recommendations
5. Explore and mobile polish

## API

- `GET /api/works?q=` search by title, ISBN, author or illustrator, ignoring accents
- `POST /api/works`, `GET|PATCH|DELETE /api/works/:id`
- `POST /api/works/:id/editions`, `PATCH|DELETE /api/works/:id/editions/:editionId`

The database is `apps/api/data/whatbook.db`, or `DB_PATH`. Tests: `pnpm --filter @whatbook/api test`.
