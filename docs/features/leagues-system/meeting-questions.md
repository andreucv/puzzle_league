---
slug: leagues-system
feature: Leagues system
status: draft
created: 2026-10-08
updated: 2026-10-08
related:
  - docs/features/leagues-system/requirements_from_first_organizer.md
  - docs/features/leagues-system/territorial-leagues-policy.md
  - docs/explorations/needs-refinement/001-Leagues.md
  - docs/features/leagues-system/03-design.md
  - docs/features/leagues-system/04-plan.md
---

# Leagues — meeting questions (organizers meeting, 2026-10-08)

Preparation for the meeting with the SingularMents league organizer and other competition
organizers. Goal: shape a league system that fits SingularMents but stays generic enough for other
organizers. Answers are to be filled in after the meeting and fed into `/feature-problem`
(`01-problem.md`).



## Working definition

A **league** is a meta-competition (a ranking) that lasts for a period of time, may or may not have
a trophy/reward at the end, and groups organizers whose competitions have something in common.

## Current state of the decisions

| Topic | Status | Notes |
|---|---|---|
| League ↔ competition cardinality | **Leaning many-to-many**, to confirm in the meeting | Conflicts with current schema: `Competition.leagueId` (single league, `onDelete: Cascade` — deleting a league deletes its competitions). `001-Leagues.md` already assumes many-to-many. |
| Competition eligibility | **Manual** in v1 | League organizer approves each competition; rules like "3rd edition or later" are checked by a human, so no edition/region model is needed. |
| SingularMents periodicity | **Yearly** (one per year) | Open: same league with seasons, or a new league each year. |

## Background reasoning

### League vs season

The working definition ("a meta-competition over a period") describes a **season**: SingularMents is
a persistent identity (brand, organizers, rules) that produces one ranking per year.

| | New league each year | One league with yearly seasons |
|---|---|---|
| Model | League = period. Simple. | League (identity, managers) + Season (dates, rules, competitions, standings) |
| Rules change between years | Free — each league has its own | Rules must live on the season |
| Yearly setup | Repeated (mitigated by a "clone" action) | Create a season |
| History / identity | "Lliga SingularMents 2026–27" and "2027–28" are unrelated | One page with all seasons, past champions |
| All-time stats | Not possible without extra work | Possible |
| Cost | Low | Medium–high |

**Proposal for v1:** one league per season, with dates on the league, a **"create next edition"**
action (copies config, managers, scoring) and an optional link to the previous edition. Introduce a
real Season entity only if organizers need all-time rankings or a single cross-year page.

### Who owns the competition ↔ league relationship

A league only **reads** results; it changes nothing in the competition. Several leagues reading the
same results do not conflict technically (each has its own scoring and leaderboard). That makes
many-to-many the natural model; "only one league per competition" becomes a **policy** that can be
enforced as validation on top of a many-to-many model. Going from many-to-many to single is a
validation rule; going the other way later is a data migration.

Implications of a single league per competition:

- ✅ Simpler UI, single owner, no "my result counts in N rankings" confusion.
- ❌ Leagues compete for competitions; organizers must choose (politics, platform in the middle).
- ❌ No overlapping leagues: regional inside national, thematic (juniors, pairs, 1000 pieces),
  platform-wide ranking.
- ❌ A criteria-based league cannot include a competition already taken by another league.
- ❌ Re-link per season if leagues are yearly.

Implications of many-to-many:

- ✅ Mirrors sport (a race counts for a regional cup and a national ranking).
- ✅ Generic for every organizer.
- ❌ Needs a consent rule (can a league count my competition without asking?).
- ❌ More UI and recalculation fan-out (one result change updates N leaderboards).

### Link granularity

SingularMents rule 2 says the league is **individual**, but rule 3 counts **every category**. A
generic league likely needs category-level links, or a competition-level link with a category-type
filter.

---

## Priority questions (resolve in the meeting)

### 1. Many-to-many — does it matter to them?

- [ ] Can you imagine your competition counting in **two leagues at once** (e.g. a Catalan league
      plus a national or thematic one)?
- [ ] Would you be OK with **another league counting your competition**? Should you have to agree?
- [ ] Does anyone want **exclusivity** ("if you are in my league, you are not in theirs")? Why?

Si, una concurs pot comptar en multiples lligues.
Tot l'esforç que fem per organitzar un concurs és per a que la gent pugui participar i participi en altres competicions que no hauria anat perque tenen l'al.licient de competir un altre cop per guanyar a un altre participant.

Buscar un grup de concursos que ja estan i fer un alliga catalana. Son molts puzzles a comprar i anar als proveidors i que ens faci descomptes. Fer la compra en conjunt i al final de l'any fer una festa al final.

De les dues maneres, l-organitzador de la lliga pot demanar a altres organitzadors a que el seu concurs compti per la lliga. I l-organitzador del concurs pot demanar a l-organitzador de la lliga que el seu concurs compti per la lliga.

**Answers:**

### 2. Who initiates the link (eligibility is manual)

- [ ] Does the **competition organizer ask** to join, does the **league organizer invite** the
      competition, or can both happen?
- [ ] If the league invites, must the competition organizer **accept**?

**Answers:**

### 3. Yearly continuity

- [ ] When a new year starts, is it the **same league** for you, or a fresh one?
- [ ] Do you want: a **past champions list**, **all-time** points/attendance, a **stable URL** that
      always shows the current season? (If none matter → one league per year.)
- [ ] Can the **rules change between years**?
- [ ] SingularMents starts and ends on events, not fixed dates. Is setting dates manually each year
      enough? What happens to a competition between the end of one season and the start of the
      next?

**Answers:**

### 4. Link granularity

- [ ] Does a league count **the whole competition** or **specific categories**?
- [ ] Do pairs / team / junior / puzzle chess categories count in an individual league? If pairs
      count, does each member get the full points?
- [ ] If a person enters **two categories in the same competition**, is that two results or one?

**Answers:**

### 5. Data gaps blocking SingularMents scoring

- [ ] **Attendance:** the platform cannot distinguish DNF from DNS today (`finishTime` is null for
      both). Rule 4 gives attendance points. Who marks attendance — judge, check-in?
- [ ] **External participants** (no account): do they get points? Are points retroactively
      attributed when they claim their profile?
- [ ] **Opt-in vs automatic** ranking membership (rule 9: "participació gratuïta i voluntària").
      Public leaderboard with **minors** — consent / GDPR?

**Answers:**

---

## Secondary questions (can wait until after the meeting)

### Lifecycle and prizes

- [ ] Prizes/trophies: just announced text, or should the platform show a **final podium /
      certificate** and freeze the standings?
- [ ] When are final standings **locked**? Can results still be corrected afterwards?

### Eligibility

- [ ] What criteria do your leagues use? Region, number of editions, minimum participants, puzzle
      size?
- [ ] Can a competition be **added or removed mid-season**? What happens to points already given?
- [ ] Does a competition **outside the region** count if it is on puzzligas?

### Scoring (generic)

- [ ] How would **you** score? By position (F1-style), by time gap (SingularMents), by percentile,
      attendance-only? → decides between **fixed strategies picked by an admin** vs **parameters
      the league organizer can tune** (attendance points, winner points, points lost per minute,
      minimum points, best-N results).
- [ ] Should different puzzle sizes/difficulties give the **same maximum points**?
- [ ] **Tiebreaker** in the final standings: most wins, most attendances, best single result?
- [ ] If an organizer **corrects a result** after the category is closed, should the league
      recalculate automatically?
- [ ] SingularMents specifics:
  - [ ] "Winner" = first finisher per category?
  - [ ] Time measured from the **actual start** (`realStartTime`)? Do `extraMinutes` count?
  - [ ] Is "round up to the next minute" applied to the gap or to each finish time?
  - [ ] Does a DNF with more pieces completed earn anything beyond attendance?

### Participants

- [ ] Separate rankings (age groups, juniors, locals) or one overall ranking?
- [ ] Duplicate accounts for the same person — who merges them?

### Governance

- [ ] Is the league run by a **person** or an **association** (several co-managers)? Is the league
      organizer usually also a competition organizer?
- [ ] Should becoming a league organizer require **admin approval** (like ORGANIZER today)?
- [ ] Who settles **disputes** about points?

### Visibility and communication

- [ ] What should a participant see: total only, or a **per-competition breakdown** (which results
      count in the best 12, which are dropped)?
- [ ] Notifications: "your league position changed after competition X"? End-of-season summary?
- [ ] Do you need to **embed** the ranking on your website or **export** it (PDF/CSV) for the
      awards?

### Product strategy (internal — not necessarily to ask aloud)

- [ ] SingularMents rule 3 ("uses puzzligas to publish results") **pushes competitions onto the
      platform**. Do we want to encourage that pattern for other leagues?
- [ ] Will there ever be a **platform-wide ranking** (all puzzligas competitions)? If yes, a
      competition cannot be limited to a single league.

---

## Follow-ups after the meeting

- Fill in the answers above.
- Reconcile `docs/explorations/needs-refinement/001-Leagues.md` with the decisions.
- Remove `onDelete: Cascade` on `Competition.league` whatever the cardinality decision.
- Start `/feature-problem` → `docs/features/leagues-system/01-problem.md`.
