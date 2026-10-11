---
slug: registration-user-search-leak
stage: plan
feature: Registration partner autocomplete leaks user data
issue: null
status: approved
created: 2026-10-11
updated: 2026-10-11
related:
  - docs/features/registration-user-search-leak/01-problem.md
  - docs/features/registration-user-search-leak/02-ideas.md
  - docs/features/registration-user-search-leak/03-design.md
---

# Implementation Plan: Registration partner autocomplete leaks user data

Close the user-data leak in `GET /api/users/search`: remove matching on part of an email (the
oracle), remove email from the response, and cap and order results. The registration teammate
picker and the organizer judge picker keep working. No GitHub issue (branch
`fix_leaking_users_in_autocomplete_while_registration`).

- Design: [docs/features/registration-user-search-leak/03-design.md](03-design.md)
- Refs: `docs/ARCHITECTURE.md` → API security pipeline and search rate limiting (step 3 of the
  request flow); `docs/CONTRIBUTING.md` → Unit test conventions (colocated `*.test.ts`, server
  project, `$tests/mocks/prisma`).

## Architecture and design

Four files change and one test file is added. No schema change, migration, service, route
guard or i18n change.

| File | Change |
|---|---|
| `src/lib/database/db_user.ts` (`searchUsers`, L142-158) | Signature becomes `searchUsers(query: string)`. Trim; return `[]` if fewer than 3 chars. If it contains `@`, `where: { email: { equals: q, mode: 'insensitive' } }`; otherwise `where: { name: { contains: q, mode: 'insensitive' } }`. `select: { id, name, image }`, `orderBy: { name: 'asc' }`, `take: 5`. Export constant `USER_SEARCH_MIN_LENGTH = 3`. |
| `src/routes/(internal)/api/users/search/+server.ts` | Delete `maskEmail`. Use `USER_SEARCH_MIN_LENGTH` for the guard against the trimmed `q`; return `json({ users: await searchUsers(q) })`. The 500 path is unchanged. |
| `…/registration/+page.svelte` (`searchUsers`, L294-337) | Keep the existing 2-char gate for externals. Fetch `/api/users/search` only when `query.trim().length >= 3`; otherwise clear that slot's user results. Narrow the result type to `Pick<User, 'id' \| 'name' \| 'image'>`. The 2-char conditions in the template (L935, L986) stay. |
| `…/manage_judges/+page.svelte` | Search gate (L50) and dropdown condition (L190) become `.trim().length >= 3`. Remove `<span>{user.email}</span>` from search rows (L208); add `<Avatar.Image src={user.image ?? undefined} alt={user.name} />`. Split the type: search results `{ id, name, image }`; assigned judges keep `email` (L234, out of scope). |
| `src/routes/(internal)/api/users/search/search.test.ts` (new) | Vitest server project; mock `$lib/database/create_prisma_client` with `prismaMock` (plus `accelerateEnabled: false`), following `db_competition_categories.test.ts` and `refuse.test.ts`. |

The client-side constant is inlined as `3` in both Svelte files. `db_user.ts` imports the Prisma
client, so importing the constant from there into `.svelte` would pull server code into the client.
A comment points back at `searchUsers` in `db_user.ts`.

The cap of 5 and the ordering live in the query, so no caller can widen them. The rate limiter
(`searchRateLimiter`, 10/min) and the auth gate in `hooks.server.ts` are untouched.

## Tasks

- [x] **1. Tests first (red).** Create `search.test.ts` covering (7 tests; 5 failed against the old code):
  - [x] `q` missing, or `"  ab "` (fewer than 3 after trimming) → `200 { users: [] }`, `prisma.user.findMany` not called.
  - [x] `q=and` → `findMany` called with `where: { name: { contains: 'and', mode: 'insensitive' } }`, `take: 5`, `orderBy: { name: 'asc' }`, `select` without `email`.
  - [x] `q=Friend@Mail.com` → `where: { email: { equals: 'Friend@Mail.com', mode: 'insensitive' } }`; assert no `contains` on email anywhere in the args.
  - [x] `q=andreu@gma` (partial email) → email-equals mode, never name/contains.
  - [x] Response users have exactly the keys `id`, `name`, `image`.
  - [x] `findMany` rejects → `500 { users: [], error }`.
- [x] **2. Harden `searchUsers`** in `db_user.ts` as specified above. Run `pnpm test:unit` → green.
  *Deviation:* the minimum-length guard lives only in `searchUsers`, so `USER_SEARCH_MIN_LENGTH`
  stays module-private (nothing else needs it).
- [x] **3. Simplify the endpoint**: delete `maskEmail` and its comment. Update the
  file's doc comment to state the "name substring or exact email, never email substring" rule.
  The endpoint also maps users to `{ id, name, image }` explicitly as defense in depth.
- [x] **4. Registration page:** split the 2/3-char gates in `searchUsers()`; narrow the result type
  (`SearchUser`, also used for `PendingSignup.users` and `addTeammate`).
- [x] **5. Judge picker:** 3-char gates, remove the email line, add the avatar image.
  *Deviation:* `JudgeUser` was only used for search results (assigned judges are typed by the
  server load), so it was changed in place (`email` → `image`) instead of split.
- [x] **6. Static checks:** `pnpm check` → 0 errors, 0 warnings; full `pnpm test:unit` → 46 files,
  437 tests passing. (`pnpm lint` does not exist in this repo; ESLint is not installed.)
- [ ] **7. Manual verification** (`/run`, logged in as a participant on a pairs/teams category):
  - [ ] `an` shows no platform users but still shows externals and "Add as external".
  - [ ] `and` lists at most 5 users, alphabetical; DevTools response has no `email`.
  - [ ] Typing a teammate's full email finds them; a partial email (`name@gm`) finds no one.
  - [ ] As an organizer in manage judges: search by name (≥3), the avatar shows, there is no email line, and assigning still works.
- [ ] **8. Close-out:** after merge, run **`/feature-doc`** to write `05-workflow.md`.

## Open questions

None. Resolved 2026-10-11:

1. Unit tests plus the manual check are enough; no E2E run is required before merge.
2. No note in `docs/ARCHITECTURE.md`; the search privacy rule lives in this feature folder (and in
   `05-workflow.md` after merge).
3. No `graphify update` step for this change.
