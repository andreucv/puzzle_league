---
slug: leagues-system
feature: Leagues system — territorial leagues policy
status: draft
created: 2026-10-11
updated: 2026-10-12
related:
  - docs/features/leagues-system/meeting-questions.md
  - docs/features/leagues-system/requirements_from_first_organizer.md
  - docs/features/leagues-system/puzzligas_leagues_req_document.md
  - docs/features/leagues-system/03-design.md
  - docs/features/leagues-system/04-plan.md
---

# Territorial leagues policy

Product decision for the leagues system. It must be **published to the public** (see
[Publication requirements](#publication-requirements)) so that an admin declining a league request
can point to a stable, written policy instead of a personal decision.

## Decision

There are two kinds of league:

| | **Organizer league** | **Official territorial league** |
|---|---|---|
| Created by | Any organizer, **after admin approval** | PuzzLigas (admin) only, **on demand**: any registered user can request one, and the admin creates it when at least **3 competitions** in the territory would count in the current season |
| Name | The organizer's own brand ("Lliga SingularMents 2026–27") | The territory ("Lliga de Catalunya") |
| Geographic reach | Free — may include competitions from a whole region | Exactly one territory |
| Which competitions count | Chosen by the league organizer | Automatic: every competition in the territory using the platform; a competition organizer can opt out (and back in) at any moment during the season |
| Season | Defined by the league owner | Calendar year (1 January – 31 December), the same for every official league |
| Scoring | Selected by the league managers from the platform-provided list | Selected by an admin from the same platform-provided list and published on the league page |
| Managers | The organizer(s) | **None.** Calculated by the platform |

**Reserved territories** — only official leagues may represent them:

- The state (Spain).
- Autonomous communities (Catalunya, Aragón, Comunitat Valenciana, Región de Murcia…).
- Provinces (Barcelona, Girona, Lleida, Tarragona…).

Smaller areas (comarca, municipality) are **not reserved** for now; revisit if the same conflicts
appear at that level.

**What is restricted is the claim, not the reach.** An organizer league may count competitions all
over Catalunya (SingularMents does), but its name must lead with the organizer's own brand and must
not present it as *the* league of a reserved territory ("Lliga de Catalunya", "Lliga Catalana de
Puzles", "Liga de Barcelona"). The territory can be described in the league description. The admin
has the final say on borderline names and may ask for a rename before approving.

Because a competition can count in **many leagues at once**, an official territorial league never
excludes organizer leagues, and no league can lock a competition in or out.

### Why (internal)

- A territorial name carries institutional weight. First-come-first-served would let one organizer
  claim it, and the platform would be implicitly picking a side in community disputes.
- An official league with no human manager has nothing to fight over: eligibility comes from the
  competition's postal code and points from a published scoring method.
- Creating official leagues on demand, with a minimum of 3 competitions, avoids empty leagues while
  still letting the community ask for the territories it cares about.
- The social goals organizers mentioned (joint puzzle purchases, supplier discounts, end-of-year
  party) do not need ownership of the ranking; organizer leagues or associations can run them.

### Territory ↔ postal code

Spanish postal codes start with the province code, so territories map to prefixes of
`Competition.postalCode`:

| Territory | Prefixes |
|---|---|
| Catalunya | `08` Barcelona, `17` Girona, `25` Lleida, `43` Tarragona |
| Aragón | `22` Huesca, `44` Teruel, `50` Zaragoza |
| Comunitat Valenciana | `03` Alacant, `12` Castelló, `46` València |
| Región de Murcia | `30` |
| España | all |

Note: `08*` alone is the **province of Barcelona**, not Catalunya.

## Publication requirements

When the leagues feature ships:

1. A public page (proposed: `/how-it-works/leagues`, sibling of the existing participant/organizer
   guides) contains the policy text below, with a stable anchor (e.g. `#territorial-leagues`).
2. The **create league** form links to it next to the name field.
3. The admin **decline** action for a league request offers this policy as a reason and includes
   the link in the notification sent to the organizer.
4. The page explains how to **request an official territorial league** and links to the request
   form.
5. `docs/PRODUCT.md` is updated with the two league kinds once implemented.

## Public text (draft)

Translations to move into `src/lib/translations/{ca,es,en}/common.json` when the page is built.

### ca

> **Lligues territorials**
>
> Les lligues que representen un territori — Espanya, una comunitat autònoma (Catalunya, Aragó,
> Comunitat Valenciana, Múrcia…) o una província — són **lligues oficials de PuzzLigas**. No tenen
> organitzador: hi compten automàticament tots els concursos del territori que fan servir la
> plataforma, i la puntuació segueix un mètode públic, igual per a tothom i visible a la pàgina de
> cada lliga. La temporada coincideix amb l'any natural. Qualsevol organitzador pot demanar, en
> qualsevol moment de la temporada, que el seu concurs no hi compti.
>
> Qualsevol persona registrada pot demanar que es creï la lliga oficial d'un territori. PuzzLigas
> la crea quan hi ha almenys tres concursos del territori a la temporada en curs.
>
> Els organitzadors poden crear les seves pròpies lligues, amb el nom de la seva entitat o marca,
> i hi poden incloure concursos de qualsevol lloc. El que no poden fer és presentar-les com la
> lliga d'un territori. Per això, les sol·licituds de lligues amb un nom territorial (per exemple
> «Lliga de Catalunya» o «Lliga Catalana de Puzles») no s'aproven.
>
> Un mateix concurs pot comptar per a diverses lligues alhora, de manera que les lligues
> territorials i les dels organitzadors conviuen sense que ningú hagi de triar.

### es

> **Ligas territoriales**
>
> Las ligas que representan un territorio — España, una comunidad autónoma (Cataluña, Aragón,
> Comunitat Valenciana, Murcia…) o una provincia — son **ligas oficiales de PuzzLigas**. No tienen
> organizador: cuentan automáticamente todos los concursos del territorio que usan la plataforma, y
> la puntuación sigue un método público, igual para todos y visible en la página de cada liga. La
> temporada coincide con el año natural. Cualquier organizador puede pedir, en cualquier momento de
> la temporada, que su concurso no cuente.
>
> Cualquier persona registrada puede pedir que se cree la liga oficial de un territorio. PuzzLigas
> la crea cuando hay al menos tres concursos del territorio en la temporada en curso.
>
> Los organizadores pueden crear sus propias ligas, con el nombre de su entidad o marca, e incluir
> concursos de cualquier lugar. Lo que no pueden es presentarlas como la liga de un territorio. Por
> eso, las solicitudes de ligas con un nombre territorial (por ejemplo «Liga de Aragón» o «Liga
> Valenciana de Puzles») no se aprueban.
>
> Un mismo concurso puede contar para varias ligas a la vez, así que las ligas territoriales y las
> de los organizadores conviven sin que nadie tenga que elegir.

### en

> **Territorial leagues**
>
> Leagues that represent a territory — Spain, an autonomous community (Catalunya, Aragón, Comunitat
> Valenciana, Murcia…) or a province — are **official PuzzLigas leagues**. They have no organizer:
> every competition in the territory that uses the platform counts automatically, and points follow
> a public scoring method, the same for everyone and shown on each league's page. The season is the
> calendar year. Any organizer can ask, at any moment during the season, for their competition not
> to count.
>
> Any registered user can ask for the official league of a territory to be created. PuzzLigas
> creates it once there are at least three competitions in the territory in the current season.
>
> Organizers can create their own leagues under the name of their association or brand, and include
> competitions from anywhere. What they cannot do is present them as the league of a territory, so
> requests for leagues with a territorial name (for example "League of Catalunya" or "Catalan
> Puzzle League") are not approved.
>
> A competition can count in several leagues at once, so territorial and organizer leagues coexist
> and nobody has to choose.

## Open points

Detailed requirements are in `puzzligas_leagues_req_document.md` (territorial section).

- Which scoring methods the platform list offers initially (e.g. SingularMents' time-gap formula,
  a position-based one) and which one new official leagues use by default.
- Official leagues and public rankings of minors (consent / GDPR), same question as organizer
  leagues.
