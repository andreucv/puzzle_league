# Puzzligas Open Leagues requirements document

There are two types of leagues: territorial leagues that are created by the system administrators and open leagues that can be created by any registered organizer user. The requirements for the open leagues are described below.

R1. Any registered organizer user can request the creation of a new league.
R2. The request must include: name of the league, description of the criteria to add competitions to the league, which competitions will be the first ones to be added to the league.
R3. The league creation request must have these states: pending, approved, rejected. Each state must be visible to the organizer user that requested the league creation. And the change of state from pending to approved or rejected must be done by an admin user and give a reason, so that the organizer user can understand why the request was rejected or approved.
R4. The requester becomes the league owner and can edit the league description and criteria to add competitions to the league.
R5. Each league has one scoring method chosen from a platform-provided list. Changing the scoring method recalculates the league's standings for the current season; past seasons stay locked.
R6. Deleting a league does not remove the competitions linked to it and does not remove the standings.

## League creation request
1. Request fields:
    - Name of the league (text field)
    - Description of the criteria to add competitions to the league (text field)
    - Initial list of competitions to be added to the league (text field)
    - Image for the league (optional)
2. Naming of the league is subject to approval by an admin user. The name must be unique and not contain offensive words.
3. Admin is notified of the new league creation request and can approve or reject it. The admin must provide a reason for the approval or rejection. The requester is notified of the decision and the reason.

## League management after approval
1. Initially, the league owner is the manager of the league and can edit the league description and criteria and the name. The edition must go through an approval process by an admin user.
2. The league owner can add other organizer users as managers of the league. The league owner can remove managers from the league.
3. Deleting a manager does not delete the competitions added by that manager to the league.

## Linking competitions to a league
This is an uncertain process right now, need to explore more.

## Season / time period
1. Open leagues can have a season defined by the league owner. The season can be defined by a start and end date, or by a the first start date of the first competition added to the league and the last end date of the last competition added to the league. The season can be changed by the league owner.
2. Leagues do have the season concept. No new leagues with the same name with the year change in the name.

## Participants and membership
1. As a participant, joining a league is automatic when the participant registers for a competition that is linked to the league. Only participants with points show up in the league standings.
2. The participant can leave the league at any time with a menu in their profile. Leaving the league does hide them from the league standings, but does not remove their results from the competitions linked to the league.
3. External participants do score in the league standings. When the profile is claimed later, the results are linked to the participant's profile and the points are added to the participant's total score in the league.
4. Pairs/teams: each member get the full points for the category result. If a competition holds two or more categories, the results of all the categories are added to the league standings.

## Scoring
1. Data needed: finish times, pieces, attendance (no-show vs did-not-finish), actual start time, extra minutes.
2. Scoring methods are fixed algorithms provided by the platform. The admin or the league managers selects one per league from a combobox; the same list is used for open and territorial leagues.
3. Tiebraker is also part of the scoring strategy.
4. The scoring method can be changed at any moment during the season, and every change recalculates the current season's standings. When the season ends, its standings are locked.

# Puzzligas Territorial Leagues requirements document

Territorial leagues are **official PuzzLigas leagues** that represent a territory (Spain, an
autonomous community or a province). They have no organizer: every competition held in the
territory counts automatically, and points follow a public scoring method selected by an admin.
The product decision behind them is in `territorial-leagues-policy.md`; this section turns it into
requirements.

TR1. Territorial leagues are created on demand. Any registered user can request a territorial
league for a territory; only admin users can approve the request and create, edit, archive and
reactivate territorial leagues.
TR2. Each territorial league represents exactly one territory from a platform-defined list, and
there is at most one territorial league per territory.
TR3. A competition is included automatically in every territorial league whose territory contains
the competition's location (derived from its postal code). Territories are nested, so one
competition can count in its province, its autonomous community and Spain at the same time.
TR4. A competition organizer can opt their competition out of any territorial league, and opt back
in, at any moment during the season.
TR5. Territorial leagues have no managers. Standings are calculated only by the platform.
TR6. Each territorial league has one scoring method, selected by an admin from the
platform-provided list (the same list as open leagues) and published on the league page.
TR7. Territorial and open leagues coexist: being included in a territorial league never prevents a
competition from being linked to any open league, and vice versa.
TR8. Reserved territorial names can only be used by territorial leagues. Open league requests that
present themselves as the league of a reserved territory are rejected (see R2–R3 of the open
leagues).

## Territories
1. Reserved territories (the only ones that can have a territorial league):
    - The state (Spain).
    - Autonomous communities (Catalunya, Aragón, Comunitat Valenciana, Región de Murcia…).
    - Provinces (Barcelona, Girona, Lleida, Tarragona…).
2. Smaller areas (comarca, municipality) are not reserved and have no territorial league for now.
3. Each territory is defined by the list of postal-code prefixes it covers (Spanish postal codes
   start with the province code). Example:

    | Territory | Postal-code prefixes |
    |---|---|
    | Catalunya | `08`, `17`, `25`, `43` |
    | Aragón | `22`, `44`, `50` |
    | Comunitat Valenciana | `03`, `12`, `46` |
    | Región de Murcia | `30` |
    | Spain | all Spanish postal codes |

    Note: `08` alone is the province of Barcelona, not Catalunya.
4. The territory list and its prefixes are maintained by the platform, not by users.

## Territorial league request and creation
1. Territorial leagues are created on demand. The platform does not promise when a league for a
   given territory will exist.
2. Any registered user can request a territorial league by choosing a territory from the list. A
   territory that already has a territorial league cannot be requested.
3. Request fields:
    - Territory (required, from the list)
    - Message (optional, why the user wants it)
4. The request has the same states as open league requests: pending, approved, rejected. The admin
   is notified of new requests and must give a reason for the decision. The requester is notified
   of the decision and the reason.
5. The admin only approves a request when at least **3 competitions** in the current season would
   be included in the league (see [Competition inclusion](#competition-inclusion)). The request
   screen shows the admin how many competitions would fit.
6. Approving a request creates the territorial league. An admin can also create one directly,
   subject to the same 3-competition minimum.
7. League fields:
    - Territory (required, from the list)
    - Name (required; defaults to the territory name, e.g. "Lliga de Catalunya")
    - Description (optional)
    - Image (optional)
    - Scoring method (required, from the platform-provided list)
8. On creation, every existing competition in the territory for the current season is included
   automatically.

## Competition inclusion
1. A competition is included in a territorial league when its postal code matches one of the
   territory's prefixes and its date falls within the league's current season.
2. Inclusion is re-evaluated when the competition's postal code or dates change.
3. Competitions without a valid Spanish postal code are not included in any territorial league.
   The competition organizer is warned about this when creating or editing the competition.
4. All categories of an included competition count, the same as in open leagues (pairs/teams: each
   member gets the full points).
5. There are no other eligibility criteria (no minimum edition, size or number of participants).
6. The competition organizer is notified when their competition is included in a territorial
   league. The notification links to the opt-out action.
7. Opt-out:
    - The competition organizer can opt out of each territorial league separately (e.g. out of
      "Spain" but still in "Catalunya").
    - The organizer can opt out or back in freely at any moment during the season.
    - Opting out removes the competition's results from that league's standings and triggers a
      recalculation. Opting back in adds the results back and triggers a recalculation.
    - Once the season ends and its standings are locked, opt-out can no longer change them.
8. An admin can exclude a competition from a territorial league (e.g. unreliable results). The
   admin must give a reason, which is shown to the competition organizer.

## League management
1. Territorial leagues have no owner and no managers. Only admins can edit the name, description,
   image and scoring method.
2. Territorial leagues cannot be deleted, only archived (same rule as R6 for open leagues:
   competitions and standings are kept).
3. While archived, a territorial league includes no new competitions and its standings are
   read-only. Reactivating it resumes automatic inclusion.

## Season / time period
1. Territorial leagues use the same season concept as open leagues: one league per territory, with
   successive seasons. No new league is created each year.
2. Unlike open leagues, the season is fixed: one season per calendar year (1 January – 31
   December), the same for every territorial league.
3. Every competition whose date falls inside the year counts in that year's season. A competition
   spanning two years counts in the season in which its start date falls.
4. At the end of a season, the final standings are locked. Past seasons and their champions remain
   visible on the league page.

## Participants and membership
1. Same rules as open leagues:
    - Joining is automatic when the participant has an entry in an included competition. Only
      participants with points show up in the standings.
    - The participant can leave each territorial league separately from their profile. Leaving hides
      them from that league's standings but does not remove their competition results.
    - External participants score. When the profile is claimed, their results and points move to
      the participant's profile.
2. Users' public results visibility settings also apply to territorial league standings.

## Scoring
1. Each territorial league has one scoring method, selected by an admin from the platform-provided
   list (the same combobox and list as open leagues).
2. The method in use, including its tiebreaker, is published on the league page so every
   participant and organizer can check their points.
3. Data needed: the same as open leagues (finish times, pieces, attendance — no-show vs
   did-not-finish —, actual start time, extra minutes).
4. The admin can change the scoring method at any moment during the season. Every change
   recalculates the current season's standings. When the season ends, its standings are locked and
   are no longer recalculated, even if the method changes later.
5. Standings of the current season are recalculated automatically when:
    - a category of an included competition is completed;
    - a result in an included competition is corrected;
    - a competition is included, opted out, opted back in or excluded;
    - a competition's postal code or dates change;
    - an external participant's profile is claimed;
    - the scoring method changes.

## Display
1. Territorial leagues are public, including for anonymous users.
2. Territorial leagues are clearly marked as official (e.g. an "Official" badge) wherever leagues
   are listed, so they are not confused with open leagues.
3. The league page shows: name, territory, description, current season standings, included
   competitions (upcoming and past), past seasons and the scoring method in use.
4. Each participant can see the breakdown of their points: which results count, which are dropped
   (if the method uses best-N) and what each competition contributed.
5. The competition page shows the territorial leagues the competition counts in.
6. Nested territories link to each other on the league pages (Spain → Catalunya → Barcelona).

## Notifications
1. Admin: a new territorial league request was submitted.
2. Requester: their territorial league request was approved or rejected, with the reason.
3. Competition organizer: their competition was included in a territorial league (with an opt-out
   link); an admin excluded it (with the reason).
4. Participant: their points or position changed after a competition's results.
5. Participant: end of season, with their final position.

## Public policy page
1. A public page (proposed: `/how-it-works/leagues`, with a stable anchor such as
   `#territorial-leagues`) explains the two kinds of league, the reserved territories, how to
   request a territorial league and the scoring methods, in en/es/ca. Draft texts are in
   `territorial-leagues-policy.md`.
2. The open league request form links to this page next to the name field.
3. When an admin rejects an open league request because of a territorial name, the rejection offers
   this policy as the reason and the notification includes the link.

## Out of scope
- Territorial leagues for comarques, municipalities or territories outside Spain.
- Prizes or awards for territorial leagues.
- An all-time ranking across seasons.

## Open questions
1. Which scoring methods the platform list offers initially (e.g. SingularMents' time-gap formula,
   a position-based one) and which one is preselected for new leagues.
2. Minors in public standings (consent / GDPR); same question as open leagues.
3. How attendance is recorded, since the scoring data needs no-show vs did-not-finish.
4. Whether puzzle chess or other special categories count, or only standard speed categories.
