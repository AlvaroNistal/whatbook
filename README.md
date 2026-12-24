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
2. Family profiles and sample data with Book DNA (done)
3. Book details, ISBN lookup, covers, shelves, reading status
4. Discover feed and recommendations (done, ahead of stage 3)
5. Explore and mobile polish

## Sample data

A new, empty database is filled with two children (Leo and Grace) and 28 real books.
Ages and Book DNA are estimates. ISBNs, publishers and translators are left empty, and titles
and credits still need checking against a catalogue. Set `SAMPLE_DATA=false` to start empty.

## Recommendations

Rule-based, in `packages/shared/src/recommend.ts`; the scoring uses no AI model. It scores Book DNA
against a child's interests, story tastes, favourites, favourite authors and ratings, and only
states a reason when the data supports it. Owning a book does not count as liking it.
Dismissing a book asks why (topic, too young, too hard, language, other); all but "other" lower
similar books, and restoring the book undoes it. The weights are first guesses, to be tuned with parents.

## Book DNA with OpenAI

`POST /api/works/:id/dna` (`apps/api/src/describe.ts`) drafts the DNA of a book that has none. It needs
`OPENAI_API_KEY`; without it the button is hidden. Calls are kept to a minimum:

- only when a parent taps "Describir con IA", never in the background
- each title and author is asked about once; the answer, or "unknown book", is reused by every family
- no automatic retries, and at most `AI_DAILY_LIMIT` calls a day (50 by default)
- tokens used are logged in the `ai_calls` table

Only titles, author and illustrator are sent. A book the model does not know is left undescribed.

## Scanning photos

`POST /api/scan` (`apps/api/src/scan.ts`) reads the titles in a photo of covers or spines: one OpenAI call per
photo, under the same daily limit. The browser shrinks the photo and drops its metadata first, and WhatBook does not store it.
Titles are matched to our own library, then to the catalogues. Nothing is added until a parent confirms the list.

## API

- `GET /api/lookup?q=` ISBN or title search in Open Library, then Google Books
- `GET /api/works?q=` search by title, ISBN, author or illustrator, ignoring accents
- `POST /api/works`, `GET|PATCH|DELETE /api/works/:id`
- `GET /api/children/:id/feed`, `GET /api/feed/together`
- `GET /api/feedback`, `PUT /api/children/:id/feedback/:workId`
- `GET|POST /api/children`, `GET|PATCH|DELETE /api/children/:id`
- `POST /api/works/:id/editions`, `PATCH|DELETE /api/works/:id/editions/:editionId`

The database is `apps/api/data/whatbook.db`, or `DB_PATH`. Tests: `pnpm --filter @whatbook/api test`.
