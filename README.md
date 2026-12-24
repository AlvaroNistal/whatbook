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

## Planned

1. Library: add, edit and browse books
2. Recognition: photograph covers or shelf spines, match them to real editions
3. Profiles: tastes per child and for the family
4. Recommendations based on the library and profiles
5. iOS app

## Library (current)

The API stores books in SQLite (`data/whatbook.db`, or `DB_PATH`).

- `GET /api/books?q=` lists books, searching title and author
- `POST /api/books`, `GET|PATCH|DELETE /api/books/:id`

```sh
pnpm --filter @whatbook/api test   # API tests
```
