---
slug: registration-user-search-leak
stage: ideas
feature: Registration partner autocomplete leaks user data
issue: null
status: draft
created: 2026-10-10
updated: 2026-10-10
related:
  - docs/features/registration-user-search-leak/01-problem.md
  - docs/features/registration-user-search-leak/03-design.md
  - docs/features/registration-user-search-leak/04-plan.md
---

# Registration partner autocomplete leaks user data — Ideas

Problem: docs/features/registration-user-search-leak/01-problem.md

## Decisions taken during ideation

| Question | Decision |
|---|---|
| Can a teammate be found by email? | **Exact full address only** (case-insensitive). No substring matching on email. |
| Does search respect `publicProfileVisibility`? | **No.** "Findable as a teammate" is separate from "public profile"; instead, cut what the response exposes. |
| Judge picker (`manage_judges`) | **Shares the same tightened endpoint** and stops showing an email line. |

## Candidate directions

### Option A — Tighten the shared endpoint (chosen)

**What:** Keep the single `GET /api/users/search` and harden it:
- Name matches by substring as today. Email matches **only** when the query contains `@` and
  equals the full address (`equals` + `mode: 'insensitive'`). No `email contains`.
- The response is `{ id, name, image }` only. No email, masked or not; `maskEmail` goes away.
- Server cap of **5** results (the number the UI shows) and a **3-character** minimum query, so
  sweeping the directory with short queries costs about 17 000 requests instead of 676.
- Both consumers (registration page, judge picker) update their client-side minimum to 3 and drop
  the `email` field / line.

**Data/powered by:** `User.name`, `User.email` (unique, so an exact match returns at most one user),
`User.image`. No schema change.
**Effort:** Quick: one query function, one endpoint, two Svelte consumers.
**Trade-off:** Fixes problems 1, 2 and 4 completely and makes 3 much harder; 5 is removed because
the shared response no longer carries anything role-specific. What remains:
- exact-email lookup still answers "is this address registered?" (one address per probe,
  rate-limited to 10/min; much weaker than reconstructing addresses).
- private users remain findable by name (by decision).
- organizers lose the email hint when two judges share a name; they can type the exact email.

### Option B — Split participant and organizer endpoints

**What:** Option A for participants, plus a separate `/api/competitions/[id]/judge-candidates`
that checks `canManageCompetition` and returns the masked email for disambiguation.
**Data/powered by:** same fields + `getCompetitionAccess`.
**Effort:** Medium.
**Trade-off:** Better disambiguation for organizers, but a second endpoint to maintain, and the
masked email still leaks domain and length to every organizer. Rejected: we don't need it yet.

### Option C — Respect visibility / opt-in "findable" flag

**What:** Hide `publicProfileVisibility = false` users from name search (exact email only), or add a
new `User.findableInSearch` flag with a settings toggle.
**Data/powered by:** `User.publicProfileVisibility`, or a new column (needs a migration).
**Effort:** Medium (visibility filter) / High (new flag + UI + default policy).
**Trade-off:** Strongest privacy, but the default is private, so most partners would become
unfindable by name and registration friction would go up. Rejected by decision.

### Option D — Relationship-scoped search

**What:** Only match by name users you share history with (co-entries, same competitions);
everyone else by exact email only.
**Data/powered by:** `Entry.users`, `Entry.createdBy`.
**Effort:** High: heavier query, and first-time pairs can't find each other by name.
**Trade-off:** Interesting for later; too complex for a leak fix.

## Recommendation

**Option A.** It closes the email oracle and the email-in-response leak with the smallest change,
needs no schema change or migration, and keeps registration working for the default-private
majority. Out of scope: per-user findability settings (C), relationship scoping (D), and
`registeredUserIds` in the registration page load (ids only; low risk).

## Open questions for design

1. Exact-email detection rule: is "query contains `@`" enough, or should it be trimmed and
   validated as an email shape first? What does a non-matching email query return (empty list)?
2. With an exact-email hit, should the UI hint that the match came from email, or render it the
   same as a name match?
3. Should the 3-char minimum count trimmed characters (e.g. `"  ab"`)?
4. Does the judge picker need any other way to tell same-named users apart (e.g. avatar only is enough)?
5. Tests: unit test for the query builder / endpoint shape (no `email` key, cap 5, no substring
   email match) — where does it live per `docs/CONTRIBUTING.md`?
