---
slug: leagues-system
stage: design
feature: Leagues system — official territorial leagues (v1)
issue: null
status: approved
created: 2026-11-11
updated: 2026-11-11
related:
  - docs/features/leagues-system/04-plan.md
  - docs/features/leagues-system/puzzligas_leagues_req_document.md
  - docs/features/leagues-system/territorial-leagues-policy.md
  - docs/features/leagues-system/meeting-questions.md
  - docs/features/leagues-system/requirements_from_first_organizer.md
  - docs/leagues_in_puzzligas.md
---

# Design: Official territorial leagues (v1)

Scope: new `League*` Prisma models, two new services (`src/lib/services/league-inclusion.ts`,
`src/lib/services/league-standings.ts`), a pure scoring module (`src/lib/leagues/`), public
pages under `/leagues`, an admin area under `/admin/leagues`, an "Official leagues" card on the
organizer competition edit page, a "Leagues" section on the profile page, and a
`/how-it-works/leagues` guide.
Refs: [ARCHITECTURE.md](../../ARCHITECTURE.md) (Data Model, Domain Workflows, Realtime And
Notifications), [PRODUCT.md](../../PRODUCT.md) (Current Boundaries), [GLOSSARY.md](../../GLOSSARY.md)
(League, External Participant, Entry ranking).
Problem / requirements: [puzzligas_leagues_req_document.md](./puzzligas_leagues_req_document.md)
(territorial section, TR1–TR8) and [territorial-leagues-policy.md](./territorial-leagues-policy.md).

## Problem

Competitions on the platform are isolated events. Organizers (SingularMents first) want a ranking
that accumulates points across competitions over a year so that participants have a reason to
travel to more competitions. The product decision (policy doc) is that leagues representing a
territory are **official, admin-created, manager-less leagues**: every competition in the territory
counts automatically, points follow a published method, the season is the calendar year.

**v1 scope decision (this design):** only admin-created territorial leagues. There are no
organizer-created leagues, no league ownership, no managers, and no league creation request flow.
Admins create leagues directly. Everything in the requirements about *open leagues*, *league
requests*, *owners* and *managers* is out of scope and the model is deliberately **not** shaped to
anticipate it beyond keeping the `League` entity generic.

**Guiding principle:** a league only *reads* competition results. Inclusion is derived from data the
competition already has (country, postal code, start date). Standings are a pure function of the
included competitions' entries and the scoring method, so they can always be rebuilt from scratch
for a season; nothing is incrementally patched.

## Design

### 1. Territories (platform list, in code)

Territories live in code, not in the database: `src/lib/leagues/territories.ts`.

```ts
type Territory = {
  code: string;          // ISO 3166-2 style: 'ES', 'ES-CT', 'ES-B', ...
  nameKey: string;       // translation key, e.g. 'leagues.territories.ES-CT'
  level: 'state' | 'community' | 'province';
  parent: string | null; // 'ES-B' -> 'ES-CT' -> 'ES'
  postalPrefixes: string[]; // province: ['08']; community: union of its provinces; state: all
};
```

- v1 ships the state, the 17 autonomous communities and the 50 provinces (plus Ceuta/Melilla),
  each with its 2-digit postal prefixes. Communities' prefixes are the union of their provinces'.
- A competition **matches** a territory when `competition.country === 'ES'`, `postalCode` is a
  5-digit string, and its first two digits are in `postalPrefixes`. Pure helper:
  `territoriesForPostalCode(country, postalCode): Territory[]` (returns nested chain, e.g.
  `['ES-B', 'ES-CT', 'ES']` for `08xxx`).
- Nothing else about territories is editable by users or admins.

### 2. League entity

The existing `League` model is reused and extended; `Competition.leagueId` (single league,
`onDelete: Cascade`) and `LeaguePoints` are removed (see Data / model impact).

| Field | Notes |
|---|---|
| `name` | Required. Defaults in the admin form to the localized territory name ("Lliga de Catalunya"). |
| `territoryCode` | Required, **unique** → at most one league per territory (TR2). |
| `description` | Optional. |
| `image_cld_id` | Optional, Cloudinary, same upload flow as competitions (`resolveImageUpload`). |
| `scoringMethod` | Enum, required. v1 list has one value (see §5). |
| `status` | `ACTIVE` \| `ARCHIVED`. Leagues are never deleted. |

Admin-only lifecycle: create, edit, archive, reactivate. Archiving stops automatic inclusion of new
competitions and makes standings read-only; reactivating runs a full inclusion sync for the current
season (§3) and a recalculation (§6).

Creation hint: the admin form shows "N competitions in {year} would be included" for the selected
territory (computed with the inclusion matcher over `Competition` rows of the current year). It is
informational only: there is no minimum, no warning and no block. Whether a territory deserves a
league is decided manually by the admin (decision 2026-11-11).

### 3. Competition inclusion (`league-inclusion.ts`)

A row per (league, competition) makes membership explicit so that opt-out/exclusion state and
notifications have somewhere to live:

```
LeagueCompetition
  leagueId, competitionId          @@unique
  season        Int                 // year of competition.startDate at sync time
  status        INCLUDED | OPTED_OUT | EXCLUDED
  reason        String?             // admin exclusion reason (shown to the organizer)
  createdAt, updatedAt
```

`syncCompetitionLeagues(competitionId)`:

1. Compute `wanted = ACTIVE leagues whose territory matches the competition` (§1 helper, filtered
   to leagues that exist). Season = `startDate.getFullYear()`.
2. For every wanted league without a row → create `INCLUDED` and queue an organizer notification
   (§8). For every existing row whose league is no longer wanted (postal code moved out, country
   changed, competition cancelled) → delete the row. Existing rows that are still wanted keep their
   status (opt-out survives a date edit) but get `season` refreshed.
3. For every league whose row set changed → `recalculateSeason(leagueId, season)` (and the old
   season too if the year changed).

Call sites:

- Competition create/update action (`competition/edit/[[id=integer]]/+page.server.ts`) after
  `updateCompetition`/create succeeds. Runs when `country`, `postalCode` or `startDate` changed (or
  always on create). Cancelled competitions (`CompetitionStatus.CANCELLED`, incl. the auto-cancel
  cron) are treated as not matching so their rows are removed.
- `syncLeagueCompetitions(leagueId)`: same algorithm from the league side, used on league create and
  reactivate — scans all competitions of the current year in the territory.

Organizer-facing warning: when the competition form is saved with `country === 'ES'` and a missing
or non-5-digit `postalCode`, the edit page shows an inline notice "This competition will not count
in any official league until it has a valid postal code" (not a validation error — existing
competitions may lack it).

**Opt-out / opt-in (organizer, TR4).** On the competition edit page, an **Official leagues** card
(existing competitions only; new ones read "Official leagues are assigned after saving"):

```
┌ Official leagues ─────────────────────────────────────────────┐
│ This competition counts in these official leagues.            │
│ [✓] Lliga de Catalunya   (Official)             2026 season   │
│ [✓] Liga de Barcelona    (Official)             2026 season   │
│ [ ] Liga de España       (Official)  opted out  2026 season   │
│ ⓘ Excluded by PuzzLigas from "Liga X": <reason>               │
│ Learn how official leagues work →                             │
└───────────────────────────────────────────────────────────────┘
```

- Each toggle calls `POST /api/competitions/[id]/leagues/[leagueId]` with `{ optOut: boolean }`
  (organizer guard, same access as other competition mutations). It flips `INCLUDED ↔ OPTED_OUT`
  and recalculates. `EXCLUDED` rows are shown read-only with the admin reason; the organizer cannot
  flip them.
- Disabled with a hint once the season is locked (§4).

**Admin exclusion.** From `/admin/leagues/[id]`, the included competitions table has
"Exclude…" (requires a reason, sets `EXCLUDED`, notifies the organizer) and "Re-include" (back to
`INCLUDED`, clears reason). Both recalculate.

### 4. Seasons

- Season = calendar year of `Competition.startDate`. The same for every league. No `startDate`/
  `endDate` on the league.
- A season is **locked** when its year is strictly before the current year (`year < now.year`).
  No cron, no admin action: `recalculateSeason` is a no-op for a locked season and the opt-out /
  exclusion / scoring-method actions refuse to touch it (UI disables them, API returns 409).
- **Admin backfill (decision 2026-12-23).** The lock stops automatic updates and organizer changes,
  not an explicit admin action. On `/admin/leagues/[id]`, selecting a past season offers "Calculate
  {year} season": it includes that year's competitions of the territory and rebuilds the standings,
  so a league created after 1 January can still have the previous season. It can be run again (for
  example when a December category is completed in January), keeps opt-outs and exclusions, keeps the
  scoring method a season was already scored with, and notifies nobody. Opting out, excluding and
  re-including stay blocked for past seasons.
- `LeagueSeason` row per (league, year), created lazily on first recalculation:

```
LeagueSeason
  leagueId, year                    @@unique
  scoringMethod   ScoringMethod     // copied from League on every (unlocked) recalculation
  calculatedAt    DateTime
```

  It exists so that a past season's page can show the method it was scored with after the admin
  changes the league's method later, and so "no competitions yet" vs "never calculated" can be told
  apart.
- Past seasons and their champion (position 1 of the locked standings) stay visible on the league
  page under a season selector.

### 5. Scoring methods (`src/lib/leagues/scoring/`)

Scoring is a pure module with a registry; the admin combobox is rendered from the registry so adding
a method later is a code change plus an enum value.

```ts
enum ScoringMethod { SINGULARMENTS_TIME_GAP }   // Prisma enum, v1 has one value

interface ScoringMethodImpl {
  id: ScoringMethod;
  scoreCategory(entries: ScorableEntry[]): EntryPoints[];   // one COMPLETE category at a time
  aggregate(points: EntryPoints[]): ParticipantAggregate;   // best-N, totals, tiebreak fields
  compare(a: ParticipantAggregate, b: ParticipantAggregate): number; // ordering incl. tiebreak
}
```

Input per entry (`ScorableEntry`): `entryId`, `participants` (user ids and unclaimed external
participant ids), `finishTime`, `nPiecesCompleted`, `categoryId`, `competitionId`. Only
`CONFIRMED` entries of `COMPLETE` categories of `INCLUDED` competitions are fed in.

**`SINGULARMENTS_TIME_GAP`** (the method from `requirements_from_first_organizer.md`):

| Rule | Implementation |
|---|---|
| Attendance | 6 points per entry where the participant **attended**: `finishTime != null` or `nPiecesCompleted != null`. Entries with neither are treated as no-show → 0 points. A dedicated organizer check-in workflow (marking who showed up at the venue) is a follow-up feature; until it exists, organizers must record a piece count for participants who did not finish. |
| Winner | Lowest `finishTime` in the category → 60 time points. Ties on the exact timestamp are all winners. |
| Others who finished | `gap = ceil((finishTime − winnerFinish) / 60 000)` minutes; time points `= 60 − gap`, minimum 1 (so gaps ≥ 59 min give 1). |
| Did not finish | 0 time points, attendance only. |
| Nobody finished | No time points in that category. |
| Best-N | Only the **12 highest time-point results** per participant count; attendance points are unlimited. |
| Pairs / teams | Every member of the entry gets the full entry points (R-Participants 4). |
| Multiple categories | Each category is a separate result (a person in two categories of one competition has two results). |
| Category types | All `CategoryType`s count (PUZZLE_CHESS and OTHER included). |
| Tiebreak | Total points ↓, then counted time points ↓, then number of category wins ↓, then attendances ↓; still tied → shared position, next position skipped. |

`realStartTime` and `extraMinutes` are not needed: the gap is relative to the winner's finish time.

### 6. Standings calculation (`league-standings.ts`)

`recalculateSeason(leagueId, year)`:

1. Return early if the season is locked (§4) or the league is `ARCHIVED`.
2. Load `LeagueCompetition` rows with `status = INCLUDED` and `season = year`, their `COMPLETE`
   categories, and the `CONFIRMED` entries with `users` and `externalParticipants` (with
   `claimedById`). A claimed external participant is attributed to the claiming user; an unclaimed
   one is attributed to the external participant id.
3. Run the league's scoring method per category, aggregate per participant, sort with `compare`,
   assign positions (shared positions on ties).
4. In one transaction: delete and re-insert the season's `LeagueEntryPoints` and `LeagueStanding`
   rows, upsert `LeagueSeason`.

```
LeagueEntryPoints                       // breakdown: one row per (entry, participant)
  leagueId, season, entryId
  userId?  | externalParticipantId?     // exactly one set
  attendancePoints Int, timePoints Int
  counted  Boolean                      // false = dropped by best-N
  @@unique([leagueId, entryId, userId]) @@unique([leagueId, entryId, externalParticipantId])

LeagueStanding
  leagueId, season
  userId?  | externalParticipantId?
  position Int, totalPoints Int, attendancePoints Int, timePoints Int
  competitionsCount Int, wins Int
  @@unique([leagueId, season, userId]) @@unique([leagueId, season, externalParticipantId])
```

Triggers (all call `recalculateSeason` for every `INCLUDED` league of the competition, after the
primary transaction commits, logging failures without rolling back the domain mutation — same
posture as Ably publish and emails):

| Event | Where |
|---|---|
| Category completed | `completeCategory` in `category-lifecycle.ts` |
| Category restarted or cancelled from COMPLETE | `restartCategory` / `cancelCategory` (its points must disappear while it is not COMPLETE) |
| Competition included / removed / opted out / back in / excluded | `league-inclusion.ts` and the opt-out/exclude actions |
| External participant claimed | `claimExternalParticipants` / `POST /api/external-participants/claim` → recalculates every season in which the claimed participant has `LeagueEntryPoints` |
| Scoring method changed | admin league edit action |
| Manual | "Recalculate standings" button on `/admin/leagues/[id]` |

Result corrections need no extra hook: `finishTime` can only be recorded in a `LIVE` category and
piece counts in a `STOPPED` one (`db_entry.ts`), so after `COMPLETE` the only way to change a result
is restart → complete, which is already covered.

Fan-out is bounded: a competition is in at most 3 leagues (province, community, state) and one
season, and each recalculation reads one league-season. Synchronous execution is fine for v1.

### 7. Participants: membership, leaving, visibility

- Membership is derived: a participant appears in a season's standings when they have at least one
  `LeagueStanding` row (i.e. ≥ 1 point). No join action.
- **Leave a league:** `LeagueParticipantOptOut { leagueId, userId }`. Set from the profile page
  ("Leagues" section listing every league where the user has points in any season, each with a
  "Hide me from this league" toggle). Opted-out users are still computed (their position
  influences nobody, positions are assigned before filtering) but are **not rendered** in public
  standings; they still see their own row and results when logged in. Reversible at any time, also
  for locked seasons (it only affects display).
- **`publicResultsVisibility = false`** (existing user setting): the row is rendered with the name
  replaced by "Anonymous participant", no avatar and no profile link, exactly as the results page
  hides identity but keeps the position. Admins and the user themself see the name. The user
  id is not sent either, because it leads to the public profile. These rules are applied on the server (`league-public.ts`).
- **Unclaimed external participants** are rendered as "External participant" (translated label),
  with no name, no avatar and no link, in league standings. Their position is
  kept. This differs from competition results, which keep showing the external participant's name
  so the person can find and claim it. When claimed, the recalculation (§6) moves their rows to
  the user and the name appears. The end-to-end claim workflow (how a person discovers and claims
  their league points) needs its own design later; see Out of scope.

### 8. Notifications

Two new `NotificationType` values, built as Notification Intents in
`src/lib/notifications/league_notifications.ts` and sent through `dispatchNotifications`:

| Type | Recipients | When | Email |
|---|---|---|---|
| `LEAGUE_COMPETITION_INCLUDED` | Competition creator + co-organizers | A `LeagueCompetition` row is created by sync | Yes. Link: competition edit page (`#official-leagues` anchor, where the opt-out toggle is). |
| `LEAGUE_COMPETITION_EXCLUDED` | Same | Admin excludes with a reason | Yes. Message includes the reason. |

Participant notifications ("your position changed", "end of season") are **out of v1** (fan-out to
every participant after every competition is noisy and the standings page already shows it).

### 9. Pages

All public league pages are inside `(internal)` but **not** under `(auth)`: anonymous users can
read them (TR-Display 1).

**`/leagues`** — list of leagues. A logged-in participant with points first sees **My leagues**: per
active league, position (the most prominent figure), points, number of competitions attended, distance
to the next position, and a link to the league page. It shows their most recent season with points, so last
season stays there in January. Order: each entry counts only in the smallest league that contains it
(for the order, not for the points shown), because leagues are nested and Spain would otherwise nearly
always come first. Every other league follows as a card: image, name, number of competitions in the
current season, leader's name. Archived leagues are listed at the bottom in a
collapsed "Archived" group. Linked from the main navigation (`DrawerNav.svelte`) next to
"Explore competitions".

**`/leagues/[id]`** — league page.

```
[←] Lliga de Catalunya
● Official     <description>
Part of: Liga de España · Leagues inside: B G L T

Season [2026 ▾]
Your result: position 2 with 64 points
52 for time + 12 for attendance

   Standings   |  Competitions (10)        ← tabs
 ────────────────────────────────────
  #  Participant   Pts  Time  Attend.  Comps  Wins
  1  Anna Puig     684   612     72     12     3
  2  (You) …
  How points work → /how-it-works/leagues#points
 ────────────────────────────────────
Past seasons
  2025   Champion: …                    →
```

- Standings and competitions are two tabs of the same season, without cards; the season selector sits
  above both. The territory is a subtitle only when the league name does not already contain it.
- The scoring rules are not repeated here: "How points work" links to the guide.
- Season selector lists every `LeagueSeason` year plus the current year. Locked seasons show a
  "Final" badge. The page opens on the current year, or on the latest past season while the current
  year has no competitions yet.
- Nested territory links: "part of …" links to the parent's league if it exists; "provinces" chips
  link to child leagues that exist (TR-Display 6).
- Only `INCLUDED` competitions are listed. Opted-out and excluded competitions are not shown to the
  public.
- Empty states: no included competitions yet → "No competitions in {year} yet"; competitions but no
  completed category → "Standings appear after the first results".
- A logged-in participant with points gets a "YOU" highlight, a "Go to my position" button when they
  are below position 10, and their position and points above the tabs.
- **Point breakdown (TR-Display 4), decision 2026-12-23:** there is no separate page. In the
  Competitions tab, each competition shows the points the logged-in participant got there and, for each
  category, position, time or pieces, minutes behind the winner, points (time + attendance), and a note
  on time points outside the best 12. Past competitions without points say "No points". Participants
  only see their own breakdown.
- Names in the standings link to the public profile, as in the competition results.

**Competition details page** (`competitions/competition_details/[id]`): under the header, chips
"Counts in: Lliga de Catalunya · Liga de Barcelona · Liga de España", each linking to the league.
Only `INCLUDED` rows are shown publicly; the organizer additionally sees "opted out" / "excluded"
chips in a muted style.

**Organizer competition edit page**: the "Official leagues" card of §3 and the postal-code notice.

**Profile page**: "Leagues" section of §7.

**`/admin/leagues`** (admin layout guard): table of leagues (name, territory, status, current
season competitions, last calculated) + "New league". **`/admin/leagues/[id]`**: edit form
(name, description, image, scoring method, archive/reactivate), "Recalculate standings", and the
included-competitions table with exclude / re-include. All mutations are form actions on these
pages (no public API needed for admin), guarded by the existing admin layout.

**`/how-it-works/leagues`**: public policy page. Uses the policy draft texts from
`territorial-leagues-policy.md`, **with the paragraphs about organizer-created leagues removed**
(v1 has none), in en/es/ca, with a stable `#territorial-leagues` anchor and a "How points work"
section rendered from the scoring method registry. Added to the how-it-works layout navigation.

### 10. Authorization summary

| Action | Who |
|---|---|
| Read leagues and standings | Everyone (anonymous included), subject to §7 identity rules |
| Read a point breakdown | The participant, for their own points |
| Create / edit / archive / reactivate league, change scoring method, exclude / re-include competition, recalculate | Admin (admin layout + form actions) |
| Opt a competition out / back in | Competition creator, co-organizer, admin (`getCompetitionAccess`) via `POST /api/competitions/[id]/leagues/[leagueId]` (organizer guard in `api_route_guards.ts`) |
| Hide self from a league | The user (profile form action) |

### 11. Translations

New `leagues.*` namespace in `src/lib/translations/{en,es,ca}/`: territory names, page copy, the
plain-language scoring rules, notification titles/messages, and the how-it-works text.

## Data / model impact

Schema changes (`prisma/schema.prisma` only; the migration is generated by the user with
`prisma migrate dev`):

| Change | Kind |
|---|---|
| `League`: add `territoryCode String @unique`, `scoringMethod ScoringMethod`, `status LeagueStatus @default(ACTIVE)`, `image_cld_id String?` | modify |
| `Competition.leagueId` + `league` relation + `@@index([leagueId])` | **remove** (replaced by `LeagueCompetition`) |
| `LeaguePoints` model + `User.leaguePoints` | **remove** (replaced by `LeagueStanding` / `LeagueEntryPoints`) |
| `LeagueCompetition`, `LeagueSeason`, `LeagueEntryPoints`, `LeagueStanding`, `LeagueParticipantOptOut` | new |
| enums `ScoringMethod`, `LeagueStatus`, `LeagueCompetitionStatus`; `NotificationType` += `LEAGUE_COMPETITION_INCLUDED`, `LEAGUE_COMPETITION_EXCLUDED` | new values |

Code touched by the removal: `db_league.ts` (rewrite), `db_competition.ts` (three `league: true`
includes), the `admin/review_requests` page (league mention). Nothing in the UI currently reads
`Competition.league` for behavior, so the removal is safe once those includes are dropped. If the
production database has `league` / `league_points` rows, the migration drops them; they were never
populated by a shipped feature (PRODUCT.md "Current Boundaries").

New indexes: `LeagueCompetition(competitionId)`, `LeagueStanding(leagueId, season, position)`,
`LeagueEntryPoints(leagueId, season, userId)`, `LeagueEntryPoints(leagueId, season, externalParticipantId)`.

Reused as-is: `Competition.country`, `Competition.postalCode`, `Competition.startDate`,
`Category.status`, `Entry.status/finishTime/nPiecesCompleted`, `Entry.users`,
`Entry.externalParticipants`, `ExternalParticipant.claimedById`, `User.publicResultsVisibility`,
`CompetitionCoorganizerRoleAssignment`, the notification dispatcher, Cloudinary upload helper.

Tests: pure unit tests for the territory matcher and the scoring method (fixtures: winner ties,
gap rounding, 59+ minutes, DNF, nobody finished, best-12 drop, pairs); service tests with
`prismaMock` for inclusion sync and recalculation (locked season no-op, claim re-attribution,
opt-out removal); one Playwright flow: admin creates league → competition in territory completes a
category → standings show points.

## Out of scope

- Organizer-created ("open") leagues, league owners/managers, league edit approvals (R1–R6).
- League creation requests by users and request voting (TR1 request half, `leagues_in_puzzligas.md`).
- Territories outside Spain, comarques, municipalities.
- Participant notifications on position change and at season end.
- Prizes, certificates, PDF/CSV export, embedding.
- All-time rankings across seasons.
- A second scoring method (the registry supports it, none is shipped).
- **Organizer check-in workflow** (marking participants present at the venue on the category date,
  so attendance no longer depends on a recorded piece count). Follow-up feature; it should feed the
  same `ScorableEntry` attendance flag.
- **External participant claim workflow for league points** (how a person without an account
  discovers that they have points and claims them; competition results keep showing the external
  participant's name for that purpose). Needs its own problem/design pass.
- Updating `docs/PRODUCT.md`, `docs/GLOSSARY.md` (League definition, "Season" moves from *avoid*
  to a defined term) and `docs/ARCHITECTURE.md` happens at stage 5.

## Open questions

None. All questions were resolved on 2026-11-11:

| # | Question | Decision |
|---|---|---|
| 1 | Attendance without evidence | Only entries with a finish time or a piece count count as attended. A separate organizer check-in workflow is a follow-up. |
| 2 | Season lock date | 1 January, no grace period. |
| 3 | Category types | All types count. |
| 4 | Tiebreak order | Total → counted time points → wins → attendances → shared position. |
| 5 | Minimum of 3 competitions | No limit, no warning; the admin decides manually. |
| 6 | Unclaimed external participants in public standings | Shown as "External participant" until claimed. Competition results keep showing the name. |
| 7 | Territory list size | Ship all communities and provinces. |
| 8 | Seeding | Leagues are created through the admin UI. |
