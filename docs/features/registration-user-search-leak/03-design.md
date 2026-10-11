---
slug: registration-user-search-leak
stage: design
feature: Registration partner autocomplete leaks user data
issue: null
status: approved
created: 2026-10-10
updated: 2026-10-10
related:
  - docs/features/registration-user-search-leak/01-problem.md
  - docs/features/registration-user-search-leak/02-ideas.md
  - docs/features/registration-user-search-leak/04-plan.md
---

# Design: Registration partner autocomplete leaks user data

Scope: `GET /api/users/search` (`src/routes/(internal)/api/users/search/+server.ts`),
`searchUsers()` (`src/lib/database/db_user.ts:142-158`), and its two consumers: the registration
page (`src/routes/(internal)/competitions/competition_details/[id=integer]/registration/+page.svelte`)
and the judge picker (`src/routes/(internal)/(auth)/competition/[id=integer]/manage_judges/+page.svelte`).
Refs: `docs/ARCHITECTURE.md` (API security pipeline, search rate limiting), `docs/CONTRIBUTING.md`
(unit test conventions). Problem: docs/features/registration-user-search-leak/01-problem.md.
Ideas: docs/features/registration-user-search-leak/02-ideas.md (Option A).

## Problem

Any authenticated user can call the user search with any query. Because the query still matches
`email contains q`, whether a user appears in the results shows whether `q` is part of that user's
email. That makes it possible to confirm an address or rebuild it character by character, which
defeats the masking added in `39bb992`. The masked email still exposes the domain and the length
of the part before the `@`, and short queries let anyone list the whole user directory.

**Guiding principle:** the search may answer only "who is called *X*?" and "does exactly this
address belong to someone?". It must never answer anything about part of an email, and it returns
only what the picker UI shows.

## Design

### 1. Query semantics (`searchUsers`)

The input is trimmed first. Then there are two mutually exclusive modes:

| Trimmed query | Mode | Prisma `where` |
|---|---|---|
| fewer than 3 chars | none | the endpoint returns `{ users: [] }` without querying |
| contains `@` | **exact email** | `email: { equals: q, mode: 'insensitive' }` |
| otherwise | **name** | `name: { contains: q, mode: 'insensitive' }` |

- There is never an `OR` across name and email, and no `contains` on email anywhere.
- A partial email (`andreu@gma`, `@gmail.com`) is treated as an email lookup, so it matches nothing
  and returns `[]`. That removes the oracle.
- `select: { id, name, image }`. `email` is no longer selected.
- `orderBy: { name: 'asc' }`, `take: 5`. The cap and ordering live in the query, not in a parameter
  callers can raise.
- The caller is **not** excluded (organizers may assign themselves as judges; the registration UI
  already greys out people already registered).

### 2. Endpoint response (`/api/users/search`)

- `GET ?q=…` → `200 { users: Array<{ id: string; name: string; image: string | null }> }`.
- At most 5 users. Empty array for `q` missing or shorter than 3 characters after trimming, and when
  nothing matches.
- `maskEmail` is deleted, and no email field appears in any form.
- Error path unchanged: `500 { users: [], error: 'Failed to search users' }`.
- Auth, CSRF and rate limiting are unchanged (`hooks.server.ts` pipeline, `searchRateLimiter`
  10/min).

### 3. Registration page (participant)

```
[ search: "and"               ]
 ┌───────────────────────────────┐
 │ (img) Andreu C.               │  ← platform user (from 3 chars)
 │ (img) Andrea P. · already reg.│  ← greyed out, unchanged
 │ Previously registered         │  ← externals (from 2 chars, unchanged)
 │ (?)  Andy (external)          │
 │ (+)  Add "and" as external    │  ← from 2 chars, unchanged
 └───────────────────────────────┘
```

- `searchUsers(slotId, …)` keeps the 2-char gate for the **external** fetch and the
  "Add as external participant" button. The **user** fetch only fires when
  `query.trim().length >= 3`. Below that, user results for the slot are cleared and no request
  is spent against the 10/min limit.
- The client-side `.slice(0, 5)` stays harmless; the server already caps at 5.
- Rendering is unchanged: the page already uses only `id`, `name`, `image`. The `User` type from
  `$prisma/browser` is narrowed to `Pick<User, 'id' | 'name' | 'image'>` for search results.
- Typing an exact address (`friend@mail.com`) shows that one user if it exists, rendered like any
  other result, without saying it matched by email. The "Add as external" button still appears.

### 4. Judge picker (organizer)

```
 ┌───────────────────────────────┐
 │ (img) Participant One     (+) │   ← email line removed, avatar image added
 └───────────────────────────────┘
```

- Client gate changes from 2 to 3 chars for both the fetch and the dropdown's visibility condition
  (`(searchQueries[id] ?? '').length >= 2` → `.trim().length >= 3`).
- The result row drops `<span>{user.email}</span>` and adds
  `<Avatar.Image src={user.image ?? undefined} alt={user.name} />` before the existing fallback.
- `JudgeUser` for **search results** no longer has `email`. The **assigned-judges list** keeps
  showing `judge.email` from the page's own manager-only server load; that list is out of scope.

### 5. Edge cases

- `"  ab "` → trimmed to `ab` (2 chars) → `[]`.
- `"Ann@"` / `"@"` → email mode, exact match fails → `[]`.
- A name containing `@` → only findable by exact email. Accepted; names with `@` are not expected.
- Case: `FRIEND@Mail.com` matches `friend@mail.com` (insensitive).
- Same-named users: up to 5 alphabetical results with avatars; the user types more or uses the exact
  email.

### 6. Testing

- **Unit (Vitest, server project)** colocated as
  `src/routes/(internal)/api/users/search/search.test.ts`, following
  `api/registrations/[id]/refuse/refuse.test.ts`, with Prisma mocked:
  - fewer than 3 chars after trimming → `[]`, Prisma not called.
  - name query → `where` is `name contains` only; `take: 5`; `orderBy name asc`.
  - query with `@` → `where` is `email equals` (insensitive) and has no `contains` on email.
  - response objects have exactly the keys `id`, `name`, `image` (no `email`).
- **E2E:** none added. Existing flows keep passing: the judge assignment test searches
  `'Participant'` (≥3 chars), and the registration helpers only use the external path.

## Data / model impact

- **No schema change, no migration.**
- Reused: `User.name`, `User.email` (`@@unique`, so an exact match returns at most one row),
  `User.image`.
- Changed query: `searchUsers()` (only caller is `/api/users/search`).
- Rate limiter, auth pipeline and route guards: unchanged.

## Out of scope

- Respecting `publicProfileVisibility` or a new "findable" flag (rejected in ideas, Option C).
- Separate organizer endpoint with masked email (Option B).
- Full email in the manage-judges **assigned list** (manager-only server load); possible follow-up.
- `registeredUserIds` in the registration page load (ids only).
- Residual risk accepted: an exact address can still be confirmed as registered, one per request,
  within the 10/min search limit.

## Open questions

None. All resolved during grilling (2026-10-10):

1. Minimum 3 chars applies to the user search only; externals stay at 2.
2. Email mode is triggered by `@`; it uses exact match only and never mixes with name matching.
3. The caller is not excluded from results.
4. Results ordered `name asc`, capped at 5 server-side.
5. The judge picker shows the avatar image instead of the email.
6. The assigned-judges full email is out of scope.
