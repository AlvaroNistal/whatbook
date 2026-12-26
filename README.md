# Cuentiboo

A catalogue of the children's books your family owns, in English and Spanish,
that learns what each child likes and recommends what to buy next.

## Layout

- `apps/web`: web app for phone and desktop (React + Vite)
- `apps/api`: API (Hono on Cloudflare Workers, with a D1 database)
- `packages/shared`: types used by both

## Develop

```sh
pnpm install
cp .dev.vars.example .dev.vars   # then fill it in
pnpm dev       # the whole app as it runs online: http://localhost:8787
pnpm dev:web   # optional: http://localhost:5173, reloads the pages as you edit
pnpm typecheck
pnpm test
```

Open `/admin` to create a family link, then open the link.

## Put it online

`wrangler.jsonc` describes everything: one Worker serves the pages and the API, on Cloudflare's free plan.

1. In the Cloudflare dashboard, create a Worker from this GitHub repository. Leave the build command empty; the deploy command is `npx wrangler deploy`.
   The first deploy creates the `whatbook` database in the EU. The API creates and updates the tables itself.
2. In the Worker's settings, add `ADMIN_KEY` and `OPENAI_API_KEY` (and `GOOGLE_BOOKS_API_KEY`) as secrets, and `CONTACT_NAME` and `CONTACT_EMAIL` as text.
3. Open `/admin` and create a link for each family.

Every later push to the connected branch is deployed. To change the tables, add a version at the end of `MIGRATIONS` in `apps/api/src/db.ts`.

## Test copy, restoring and alerts

The test copy is a second Worker, `whatbookapp-staging`, with its own database. It never holds real families.

Set up once:

1. In Cloudflare (My Profile, API Tokens), create a token from the "Edit Cloudflare Workers" template and add the permission Account, D1, Edit.
2. In GitHub (Settings, Secrets and variables, Actions), add it as `CLOUDFLARE_API_TOKEN`, and the account id as `CLOUDFLARE_ACCOUNT_ID`.
3. Push the `staging` branch. After the first publish, give the new Worker its own `ADMIN_KEY` secret (not the live one), and `OPENAI_API_KEY` if scanning and voice are to be tried there.

To try a change: push it to `staging` (`git push -f origin HEAD:staging`), look at the test copy, then push to `main`.

In GitHub, under Actions:

- **Restore**, with "drill", rehearses on the test copy: it deletes a row and brings it back.
- **Restore**, with "restore", puts a database back to a moment within the last 7 days (30 on the paid plan). Anything written after that moment is lost, including a family's deletion of their data, which must then be repeated.
- **Alerts** asks the live site every half hour whether it and its database answer, and whether any request failed in the last hour. A failed run sends you GitHub's email. What failed is in the `server_errors` table and Cloudflare's logs. GitHub pauses timed runs after 60 days without changes to a public repository.

## Families and privacy

- A family gets in with a private link, exchanged for a cookie that lasts 180 days. Only hashes of links and sessions are stored.
- Every query in `works.ts` and `children.ts` names the family; `accounts.test.ts` checks that one family cannot reach another's data.
- Nothing is saved about a family's children or books until a parent accepts. Raise `CONSENT_VERSION` when the privacy text changes in substance.
- Parents can download or delete everything under Familia. `/admin` shows only names, dates and whether they accepted, and the waiting list.
- D1 keeps automatic backups for 7 days on the free plan. The privacy text says so; change it if the plan changes.
- The privacy text has not been reviewed by a professional.

## Public page and waiting list

Whoever visits without an account sees `apps/web/src/pages/Landing.tsx` (styles and drawings in `apps/web/src/landing`, texts under `landing` in `messages.ts`).
Its books are drawn for the page and are not real ones. `/?lang=en` opens it in English, and `/landing` shows it even to a family that is logged in.

- `POST /api/waitlist` keeps the email, the language and the date in the `waitlist` table, and nothing else. It gives the same answer to an address that was already there.
- It is off until `CONTACT_NAME` and `CONTACT_EMAIL` are set, and takes five sign-ups a minute from one address (`ratelimits` in `wrangler.jsonc`).
- `/admin`, under Lista de espera, lists the emails, copies them and removes whoever asks. Nothing is sent automatically, not even a confirmation.
- The site's address, for sharing and search engines, is `VITE_SITE_URL` in `apps/web/vite.config.ts`: change it with the domain.
- Search engines are still told to stay away. To be found, remove `noindex` from `apps/web/index.html` and `apps/web/public/_headers`.

## Product decisions

- Spanish first, English second: the app opens in Spanish, and Spanish is listed first.
- First test audience: Spanish-speaking parents at a bilingual school.
- A *work* (the story) has one or more *editions* (language, publisher, ISBN, owned or not).

## Stages

1. Shell, navigation, design system, works and editions (done)
2. Family profiles and sample data with Book DNA (done)
3. Book details, ISBN lookup, covers, shelves, reading status
4. Discover feed and recommendations (done, ahead of stage 3)
5. Explore: describing a book by tapping words (done). Mobile polish

## Starting books

Each new family starts with 28 real books as suggestions, none marked as at home (`apps/api/src/seed.ts`).
Ages and Book DNA are estimates. ISBNs, publishers and translators are left empty, and titles
and credits still need checking against a catalogue. The sample children Leo and Grace exist only in the tests and the preview.

## Recommendations

What a parent asks to avoid (`avoid`) and languages a child has no contact with are strict filters, never weighed
against anything else. Notes are for the family only and do not affect recommendations.

Discover opens with five books a day for each child to swipe (`GET /api/children/:id/today`, `buildDeck`); the day's five are stored, so they stay the same until midnight in Madrid.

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
- no automatic retries, and at most `AI_DAILY_LIMIT` calls a day in all (50) and `AI_FAMILY_LIMIT` per family (15)
- tokens used are logged in the `ai_calls` table

Only titles, author and illustrator are sent. A book the model does not know is left undescribed.

## Profiles by voice

A profile can be made by talking, one question at a time, or both (`apps/web/src/components/ProfileBuilder.tsx`).
`POST /api/listen` (`apps/api/src/listen.ts`) takes a recording of up to two minutes, or text, and returns what it says about the child.

- A recording takes two OpenAI calls (transcription with `gpt-transcribe`, then matching to the profile); text takes one. Both count towards the daily limits.
- Neither the recording nor the transcript is stored. Nothing is saved until the parent confirms the summary.
- Anything not said stays empty and is shown as missing, except languages: Spanish is assumed native and English regular, marked as an assumption until confirmed. More messages add to it: single answers are replaced, lists grow.
- The preview does not record; it replays two sample answers and says so.

## Adding books

Everything starts from the camera; the parent only confirms the list (`apps/web/src/pages/AddBooks.tsx`).

1. *Barcodes*: the camera stays open and collects the ISBN of each book it is shown (`barcode.ts`). No AI, and no picture is sent.
2. *Covers or shelves*: up to six photos go together to `POST /api/scan` (`apps/api/src/scan.ts`), which reads titles, and any printed ISBN,
   with one OpenAI call, under the same daily limits. The browser shrinks the photos and drops their metadata first, and Cuentiboo does not store them.
   Photos chosen from the phone are checked for a barcode first, and only the rest are sent.
3. Books are matched to the family's library, then to the catalogues.

Without a book at hand, parents search by title. If no catalogue has it, a title is enough; the rest can be edited on the book's page.

## Amazon links

"Comprar en Amazon" opens a search with the title and author. It appears, with the notice Amazon asks for, once `AMAZON_TAG` (web)
or `AMAZON_APP_TAG` (phone, which Amazon approves separately) is set in `packages/shared/src/phrases.ts`.

## API

Everything except `/api/health`, `/api/session`, `/api/waitlist` and `/api/admin` needs a logged-in family that has accepted.

- `GET|POST|DELETE /api/session`, `POST /api/consent`, `GET /api/export`, `DELETE /api/family`
- `POST /api/waitlist`, `GET /api/admin/waitlist`, `DELETE /api/admin/waitlist/:email`
- `GET|POST /api/admin/families`, `POST /api/admin/families/:id/link`, `DELETE /api/admin/families/:id`
- `GET /api/lookup?q=` ISBN or title search in Open Library, then Google Books (also asked when a typo leaves no good match); results are re-ranked, because catalogues contain spin-offs, missing authors and wrong languages
- `GET /api/works?q=` search by title, ISBN, author or illustrator, ignoring accents
- `POST /api/works`, `GET|PATCH|DELETE /api/works/:id`
- `GET /api/children/:id/today`
- `GET|PUT|DELETE /api/children/:id/gift`: the link to a child's gift list; `GET /api/gift` is the only family data readable without logging in (nickname and wanted books, with the link's token in `X-Gift-List`)
- `GET /api/children/:id/feed`, `GET /api/feed/together`
- `GET /api/feedback`, `PUT /api/children/:id/feedback/:workId`
- `POST /api/listen` what a voice message or text says about a child; saves nothing
- `GET|POST /api/children`, `GET|PATCH|DELETE /api/children/:id`
- `POST /api/works/:id/editions`, `PATCH|DELETE /api/works/:id/editions/:editionId`

## Phone app (`apps/mobile`)

React Native with Expo SDK 58. It uses the same server, texts and book logic as the website.

1. Install Node 22 and pnpm (`npm install -g pnpm@10.28.0`) on the computer, and **Expo Go** from the App Store on the phone.
2. `git clone https://github.com/AlvaroNistal/whatbook && cd whatbook && pnpm install`
3. `pnpm phone`, with the phone on the same Wi-Fi, and scan the code with the phone's camera.

It talks to the live server, so what you do there is real. To use another: `EXPO_PUBLIC_SERVER=http://192.168.1.20:8787 pnpm phone`. No Xcode is needed for this. After an update: `git pull && pnpm install && pnpm phone`. The browser build (`expo export --platform web`) is only for automatic checks.

The camera reads barcodes on the phone. In saved photos only Android can; on iPhone those photos go to the AI, which also reads printed ISBNs.
