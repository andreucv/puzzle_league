---
slug: leagues-system
stage: plan
feature: Leagues system — official territorial leagues (v1)
issue: null
status: approved
created: 2026-11-11
updated: 2026-11-11
related:
  - docs/features/leagues-system/03-design.md
  - docs/features/leagues-system/puzzligas_leagues_req_document.md
  - docs/features/leagues-system/territorial-leagues-policy.md
  - docs/features/leagues-system/meeting-questions.md
title: Official territorial leagues (v1)
date_created: 2026-11-11
last_updated: 2026-11-11
---

# Implementation Plan: Official territorial leagues (v1)

Implement admin-created territorial leagues: a competition is included automatically in the leagues
of the territories that contain its postal code, standings per calendar-year season are computed
from completed category results with the SingularMents time-gap method, and the result is public.
No organizer-created leagues, no managers, no request flow.

Design: [03-design.md](./03-design.md) (approved 2026-11-11). Issue: none yet.
Docs: [ARCHITECTURE.md](../../ARCHITECTURE.md) (Data Model, Domain Workflows, Realtime And
Notifications), [CONTRIBUTING.md](../../CONTRIBUTING.md) (commands, testing, data-model guidance),
[GLOSSARY.md](../../GLOSSARY.md).

## Architecture and design

### Layering (follows the existing service pattern)

```
src/lib/leagues/territories.ts            pure data + matcher (no Prisma)
src/lib/leagues/scoring/{index,types,singularments_time_gap}.ts   pure scoring registry
src/lib/database/db_league.ts             Prisma queries only (rewritten)
src/lib/services/league-inclusion.ts      sync LeagueCompetition rows, notify organizers
src/lib/services/league-standings.ts      recalculateSeason, season lock rule
src/lib/notifications/league_notifications.ts   intent builders → dispatchNotifications
```

Pages call services; services call `db_league.ts`; scoring and territories have no I/O so they get
plain unit tests. Recalculation is always a full rebuild of one (league, season): delete and
re-insert `LeagueEntryPoints` + `LeagueStanding` in one transaction, upsert `LeagueSeason`.

### Schema (`prisma/schema.prisma` only; the user runs `prisma migrate dev`)

- `League`: add `territoryCode String @unique`, `scoringMethod ScoringMethod`,
  `status LeagueStatus @default(ACTIVE)`, `image_cld_id String?`; replace `competitions` and
  `leaguePoints` relations with `leagueCompetitions`, `seasons`, `standings`, `entryPoints`,
  `participantOptOuts`.
- Remove `Competition.leagueId` / `league` / `@@index([leagueId])` and the `LeaguePoints` model
  (plus `User.leaguePoints`).
- New models `LeagueCompetition`, `LeagueSeason`, `LeagueEntryPoints`, `LeagueStanding`,
  `LeagueParticipantOptOut`; new enums `ScoringMethod { SINGULARMENTS_TIME_GAP }`,
  `LeagueStatus { ACTIVE ARCHIVED }`, `LeagueCompetitionStatus { INCLUDED OPTED_OUT EXCLUDED }`;
  `NotificationType` += `LEAGUE_COMPETITION_INCLUDED`, `LEAGUE_COMPETITION_EXCLUDED`.
- Field shapes and uniques are in design §3, §4, §6, §7.

### Hooks into existing code (surgical)

| Where | Change |
|---|---|
| `competition/edit/[[id=integer]]/+page.server.ts` (`create_update_competition`, after `updateCompetition` succeeds) | `await syncCompetitionLeagues(result.data.competition.id)` on create, or on edit when `country`, `postalCode` or `startDate` changed (compare with the previous row, same pattern as `previousStartTimes`). |
| `api/competitions/[id]/cancel/+server.ts` and `services/auto-cancel.ts` | after setting `CANCELLED`, call `syncCompetitionLeagues` (cancelled competitions match no league → rows removed → recalculation). |
| `services/category-lifecycle.ts` `completeCategory` and `restartCategory` | after the transaction and Ably publish, `recalculateLeaguesForCompetition(competitionId)` wrapped in try/catch + `console.error` (never throws into the lifecycle). `cancelCategory` needs no hook: a COMPLETE category cannot be cancelled. |
| `api/external-participants/claim/+server.ts` | after the claim transaction, `recalculateSeasonsForExternalParticipants(ids)` (looks up `LeagueEntryPoints` rows for those ids, recalculates each distinct league-season). |
| `db_competition.ts` | drop the three `league: true` includes (lines ~78, ~291, ~561). |
| `api_route_guards.ts` | add `[/^\/api\/competitions\/[^/]+\/leagues\/[^/]+$/, { guard: "competitionOrganizer" }]` in the competition-scoped ORGANIZER block. |
| `notifications/dispatcher.ts` `EMAIL_ENABLED_TYPES` | add the two league types. |
| `components/common/layout/DrawerNav.svelte` | "Leagues" item linking `/leagues` after Competitions; admin section gets "Leagues" → `/admin/leagues`. |
| `how-it-works/+layout.svelte` | generalize the cross-link so the leagues guide fits (three siblings). |

### Reuse

- Cloudinary: `resolveImageUpload` from `competition/edit/services/image-upload.server.ts` (move it
  to `src/lib/services/image-upload.server.ts` if importing across route groups is awkward; one-line
  re-export keeps the old path working).
- Admin role check pattern from `admin/review_requests/+page.server.ts`; admin layout guard already
  protects `/admin/*`.
- `getCompetitionAccess` for the opt-out endpoint (through the route guard).
- Identity-visibility pattern from `competition_details/[id]/results` (`viewerIsPrivileged`,
  `publicResultsVisibility`), reused for standings rows.
- `prismaMock` / `mockFn` from `$tests/mocks/prisma` for service tests.
- Translations live in `src/lib/translations/{en,es,ca}/common.json` under a new `leagues` key
  (territory names under `leagues.territories.<code>`), notification keys under
  `notifications.titles.*` / `notifications.messages.*`, guide text under `how_it_works_guides.leagues.*`.

### Scoring input contract

`ScorableEntry { entryId, categoryId, competitionId, participantKeys: ParticipantKey[], finishTime: Date|null, nPiecesCompleted: number|null }`
where `ParticipantKey = { userId } | { externalParticipantId }`. `league-standings.ts` builds it from
`CONFIRMED` entries of `COMPLETE` categories of `INCLUDED` competitions; a claimed external
participant becomes `{ userId: claimedById }`. Attended ⇔ `finishTime != null || nPiecesCompleted != null`.

## Tasks

### A. Foundations (no UI yet)

- [x] A1. Schema: apply the changes above to `prisma/schema.prisma`. Ask the user to run
      `pnpm prisma migrate dev --name territorial_leagues` and `prisma generate`.
- [x] A2. Remove `league: true` includes in `db_competition.ts`; `pnpm check` passes.
- [x] A3. `src/lib/leagues/territories.ts`: `TERRITORIES` (Spain, 17 communities + Ceuta/Melilla,
      50 provinces, postal prefixes, parent), `territoriesForPostalCode(country, postalCode)`,
      `getTerritory(code)`, `childTerritories(code)`. Unit test: `08xxx` → `ES-B, ES-CT, ES`;
      non-ES or malformed → `[]`.
- [x] A4. `src/lib/leagues/scoring/`: `types.ts`, `index.ts` (registry + `getScoringMethod`),
      `singularments_time_gap.ts`. Unit tests: winner 60; gap rounding up; gap ≥ 59 → 1; DNF → 0
      time + 6 attendance; no evidence → 0; nobody finished → attendance only; best-12 drop with
      `counted=false`; pairs give full points to each member; tiebreak order; shared positions.
- [x] A5. `db_league.ts` rewrite: `createLeague`, `updateLeague`, `getLeague(id)`,
      `listLeagues({ includeArchived })`, `getLeagueByTerritory`, `getLeagueCompetitions(leagueId, season)`,
      `upsertLeagueCompetition`, `deleteLeagueCompetitions`, `getSeasonStandings(leagueId, year, viewer)`,
      `getParticipantBreakdown(leagueId, year, key)`, `replaceSeasonResults(tx, ...)`,
      `getUserLeagues(userId)`, opt-out get/set.
- [x] A6. `services/league-standings.ts`: `isSeasonLocked(year)`, `recalculateSeason(leagueId, year)`,
      `recalculateLeaguesForCompetition(competitionId)`,
      `recalculateSeasonsForExternalParticipants(ids)`. Tests with `prismaMock`: locked season is a
      no-op; archived league is a no-op; claimed external participant attributed to user;
      opted-out / excluded competitions ignored.
- [x] A7. `notifications/league_notifications.ts`: `notificationsForLeagueInclusion(...)`,
      `notificationsForLeagueExclusion(...)` (recipients: creator + co-organizers; link to
      `/competition/edit/[id]#official-leagues`). Add types to `EMAIL_ENABLED_TYPES`. Add
      `notifications.titles/messages.league_competition_included|excluded` in en/es/ca.
- [x] A8. `services/league-inclusion.ts`: `syncCompetitionLeagues(competitionId)`,
      `syncLeagueCompetitions(leagueId)`, `setCompetitionOptOut(competitionId, leagueId, optOut)`,
      `excludeCompetition(leagueId, competitionId, reason)`, `reincludeCompetition(...)`. Each
      mutation ends with the relevant `recalculateSeason`. Tests: new match creates INCLUDED +
      notification; moved postal code removes rows; date edit keeps OPTED_OUT and refreshes season;
      locked season refuses opt-out (throws `SeasonLockedError`).
- [x] A9. Hooks: competition create/update action, cancel endpoint, auto-cancel service,
      `completeCategory`, `restartCategory`, claim endpoint. Extend the existing lifecycle tests
      only where a hook is added (assert the recalculation mock is called).

### B. Admin UI

- [x] B1. `/admin/leagues/+page.server.ts|+page.svelte`: table (name, territory, status, current
      season competitions, last calculated) + "New league" button. Nav link in `DrawerNav`.
- [x] B2. `/admin/leagues/[id=league]/+page.server.ts|+page.svelte` (use `new` for creation or a
      separate `/admin/leagues/new`): form (territory combobox from `TERRITORIES` minus territories
      that already have a league, name defaulting to the official territory name, description,
      image via `resolveImageUpload`, scoring method combobox from the registry), informational
      "N competitions in {year} would be included" computed with the matcher; actions `save`,
      `archive`, `reactivate`, `recalculate`, `exclude` (reason required), `reinclude`. Included
      competitions table with status chips. All actions re-check ADMIN like `review_requests`.
- [x] B3. Admin creates a league → `syncLeagueCompetitions` → standings exist for the current
      year. Verify manually with `/run` on a local DB with at least one FINISHED competition in ES.

### C. Organizer surface

- [x] C1. `POST /api/competitions/[id]/leagues/[leagueId]` (`{ optOut: boolean }`), guard entry
      in `api_route_guards.ts`, 409 on locked season, 403 on EXCLUDED rows.
- [x] C2. "Official leagues" card on the competition edit page (`id="official-leagues"`): per-league
      toggle calling C1, read-only EXCLUDED rows with reason, disabled when locked, placeholder text
      for new competitions, link to `/how-it-works/leagues#territorial-leagues`.
- [x] C3. Postal-code notice on the edit page when `country === 'ES'` and `postalCode` is missing
      or not 5 digits (pure helper `hasValidSpanishPostalCode` in `territories.ts`).
- [x] C4. Competition details page: "Counts in" chips (INCLUDED for everyone; OPTED_OUT/EXCLUDED in
      muted style for the organizer only, using the already-loaded `getCompetitionAccess`).

### D. Public pages

- [x] D1. `/leagues/+page.server.ts|+page.svelte`: active leagues cards + collapsed archived group;
      "Official" badge component (`src/lib/components/league/OfficialBadge.svelte`).
- [x] D2. `/leagues/[id=league]/+page.server.ts|+page.svelte`: header, nested territory links,
      season selector (`?season=YYYY`, defaults to current year), standings table with identity
      rules (anonymous participant, "External participant", opt-out hidden, YOU highlight),
      included competitions split upcoming/past, "How points work" expandable, past seasons with
      champion, empty states.
- [x] D3. `/leagues/[id=league]/[year=integer]/[participant]/+page.server.ts|+page.svelte`:
      breakdown table (counted vs dropped), totals, 404 for opted-out users when the viewer is not
      that user or an admin.
- [x] D4. Profile page: "Leagues" section listing `getUserLeagues(userId)` with "Hide me from this
      league" toggle (`toggleLeagueVisibility` form action next to `updateVisibility`).
- [x] D5. `/how-it-works/leagues/+page.svelte`: policy text (en/es/ca, organizer-league paragraphs
      removed), `#territorial-leagues` anchor, scoring rules rendered from the registry, link to the
      leagues list. Adjust `how-it-works/+layout.svelte` cross-links for three guides.
- [x] D6. `DrawerNav`: "Leagues" item; `isActive('/leagues')`.

### E. Verification and close-out

- [ ] E1. `pnpm check`, `pnpm lint`, `pnpm test:unit` green.
- [ ] E2. Playwright flow in `e2e/leagues/`: admin creates "Lliga de Catalunya" → organizer's
      `08xxx` competition shows the card and the chips → complete a category → standings show points
      → opt out → standings empty → opt back in.
- [ ] E3. Manual walkthrough with `/run`: anonymous visit to `/leagues`, `/leagues/[id]`,
      breakdown page; profile opt-out hides the row; admin exclude sends the notification with
      reason.
- [ ] E4. Update `docs/ARCHITECTURE.md` (data model, services, notifications),
      `docs/PRODUCT.md` (leagues section, boundaries), `docs/GLOSSARY.md` (League, Season,
      Territory, Standing, Official league), add `docs/workflows/` pointer if useful.
- [ ] E5. `graphify update .`
- [ ] E6. Run `/feature-doc` once merged → `docs/features/leagues-system/05-workflow.md`.

Suggested PR split: A (schema + services + tests), B + C (admin and organizer), D (public pages
and guide), E (docs). A alone ships nothing visible but is independently mergeable.

## Open questions

None. Resolved on 2026-11-11:

| # | Question | Decision |
|---|---|---|
| 1 | Migration drops `competition.leagueId` and `league_points` | Production has no league rows worth keeping; drop them. |
| 2 | Image-upload helper location | Move `resolveImageUpload` to `src/lib/services/image-upload.server.ts`, keep a re-export at the old path. |
| 3 | Territory names | One official name per territory in `territories.ts` (no per-locale translation); the league `name` is what admins localize. |
