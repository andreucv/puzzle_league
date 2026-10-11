---
slug: registration-user-search-leak
stage: problem
feature: Registration partner autocomplete leaks user data
issue: null
status: draft
created: 2026-10-10
updated: 2026-10-10
related:
  - docs/features/registration-user-search-leak/02-ideas.md
  - docs/features/registration-user-search-leak/03-design.md
  - docs/features/registration-user-search-leak/04-plan.md
---

# Registration partner autocomplete leaks user data — Problem

## Context

On the registration page
(`src/routes/(internal)/competitions/competition_details/[id=integer]/registration/+page.svelte:294-337`),
a participant registering a pair/team types at least 2 characters into a slot's search box. After a
debounce, the page calls two endpoints in parallel:

- `GET /api/users/search?q=…` → `src/routes/(internal)/api/users/search/+server.ts`, backed by
  `searchUsers()` in `src/lib/database/db_user.ts:142-158`.
- `GET /api/external-participants?q=…` → `src/routes/(internal)/api/external-participants/+server.ts`.

The page keeps the first 5 user results and renders only `name` + `image` per result
(`+page.svelte:937-967`). It never shows the email.

The same `/api/users/search` endpoint is also used by the organizer's judge-assignment page
(`src/routes/(internal)/(auth)/competition/[id=integer]/manage_judges/+page.svelte:59`), which
**does** render the (masked) email (`:208`, `:234`).

Access control today: `hooks.server.ts:118-134` requires an authenticated session for every
non-whitelisted `/api/*` route and applies `searchRateLimiter` (10 req/min, `rate-limit.ts:125-131`).
There is no further authorization — **any logged-in user** can call it, with any query, outside any
registration context. A previous fix (`39bb992`) masks emails in the response
(`"andreu.cv@gmail.com" → "an*******@gmail.com"`).

`/api/external-participants` is correctly scoped: it only returns unclaimed external participants
created by the caller (`createdById: userId`). **No leak there.**

## Problem

1. **The email is still a search key, so the masking is defeated by an oracle.**
   `searchUsers` matches `email contains q` (`db_user.ts:147`). The response hides the address, but
   whether a given user *appears* reveals whether `q` is a substring of their email:
   - **Account existence check:** `q=someone@company.com` → 1 result means that address is
     registered on the platform (user enumeration by email).
   - **Full address reconstruction:** starting from the masked hint (`an*******@gmail.com` gives
     the first 2 chars, local-part length and domain), an attacker extends the prefix one
     character at a time (`ana`, `anb`, … `and`, `anda`, …) and watches whether the target `id`
     stays in the results. At ~40 probes per character, a 10-char local part is a few hundred
     requests — the 10 req/min limiter slows this to hours, not impossible, and is per-account.

2. **The masked email itself leaks data.** `maskEmail` (`users/search/+server.ts:11-16`) keeps the
   **full domain** (a corporate or university domain identifies employer/school) and the
   **exact local-part length** (one `*` per hidden char). This is returned to the registration page,
   which never displays it.

3. **The whole user directory is enumerable, ignoring the privacy setting.** `User.publicProfileVisibility`
   defaults to `false` (`prisma/schema.prisma:26`) and the public profile page enforces it
   (`public_profile/[userId]/+page.server.ts:15-33`: private unless owner or organizer/admin).
   The search ignores it: any authenticated user can sweep 2-letter queries (`aa`…`zz`, 676
   requests, 20 rows each) and harvest `id`, full `name`, `image` URL and masked email of
   effectively every account — including users who chose to keep their profile private.

4. **Over-fetching.** The endpoint returns up to 20 users (`+server.ts:26`) and the full selected
   row (`...user`); the registration UI uses 5 rows and only `id`, `name`, `image`.

5. **One endpoint, two very different audiences.** The same unscoped endpoint serves a participant
   picking a teammate and an organizer picking judges for a competition they manage. Neither call
   is checked against the competition/role context, so the endpoint's exposure is the union of both
   needs, granted to everyone.

## Who it affects & why it matters

- **All registered users (data subjects):** their email can be confirmed/reconstructed, and their
  name/avatar is listable even when they opted out of a public profile. This is personal data
  (GDPR) exposed to any account holder — and accounts are free to create.
- **Participants (callers):** need a way to find a partner who is on the platform; any fix must not
  break pair/team registration.
- **Organizers:** use the same endpoint to assign judges; need to disambiguate same-named users.
- **The platform:** a credible spam/phishing vector ("you're registered on Puzzle League…") and a
  privacy-promise breach given the explicit `publicProfileVisibility` setting.

## Constraints / prior ideas

- Prior fix `39bb992` (email masking + stricter per-user search rate limit) is in place; this
  problem is what remains after it.
- Partner registration must keep working for users who have **not** made their profile public —
  otherwise most people couldn't be added as teammates (default is private).
- Keep the change surgical: endpoint + query + the two consumers; no schema change is assumed.
- Do not regress the judge-assignment flow.

## Open questions

1. Should participants be able to find a partner by **email at all**? If yes, only by *exact*
   full-address match (no substring oracle), or not at all (name only)?
2. Should the participant search respect `publicProfileVisibility`, or is "findable as a teammate"
   a separate consent from "public profile"? If private users are hidden, how does someone add a
   private partner?
3. Should the registration search and the judge search be **separate endpoints** with different
   exposure (e.g. organizers of the competition see masked email; participants see name/avatar only)?
4. Is a minimum query length > 2 (or a smaller result cap) acceptable UX-wise to make
   directory sweeping impractical?
5. Does the caller need the target `id` before submitting, or could selection be resolved
   server-side?
