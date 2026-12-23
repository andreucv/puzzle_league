import {
    CompetitionStatus,
    LeagueCompetitionStatus,
    LeagueStatus,
    Role,
} from "$prisma/enums";
import { getTerritory, type TerritoryLevel } from "$lib/leagues/territories";
import {
    getCategoryResults,
    getLeague,
    getLeagueCompetitions,
    getLeagueOptOutKeys,
    getLeagueSeasons,
    getSeasonLeaders,
    getSeasonStandings,
    getStandingTotals,
    getUserBreakdown,
    getUserEntryPoints,
    getUserLeagues,
    listLeagues,
    listLeaguesWithSeasonSummary,
} from "$lib/database/db_league";
import { currentSeason, isSeasonLocked } from "./league-standings";

/**
 * Read side of the public league pages. Identity rules are applied here, on the server, so a name
 * the viewer may not see is never sent to the browser:
 * - unclaimed external participants never show a name;
 * - users with `publicResultsVisibility = false` are anonymous. Their row carries no id either,
 *   because the id would lead to their public profile;
 * - users who hid themselves from the league are left out, positions unchanged.
 * Admins and the user themself always see the full identity.
 */
export interface LeagueViewer {
    id: string;
    isAdmin: boolean;
}

export interface LeagueParticipantView {
    kind: "user" | "anonymous" | "external";
    /** User id for the public profile link; null when there is no profile the viewer may open. */
    id: string | null;
    name: string | null;
    image: string | null;
    isViewer: boolean;
    /** Hidden from the public (only ever true for the user themself and admins). */
    hidden: boolean;
}

interface ParticipantRow {
    leagueId: string;
    user: {
        id: string;
        name: string;
        image: string | null;
        publicResultsVisibility: boolean;
    } | null;
}

export function toLeagueViewer(
    user: { id: string; roleAssignments: { role: Role }[] } | null | undefined,
): LeagueViewer | null {
    if (!user) return null;
    return {
        id: user.id,
        isAdmin: user.roleAssignments.some(
            (assignment) => assignment.role === Role.ADMIN,
        ),
    };
}

/** What the viewer may see of a participant, or null when the row must not be shown at all. */
export function describeParticipant(
    row: ParticipantRow,
    viewer: LeagueViewer | null,
    optOutKeys: Set<string>,
): LeagueParticipantView | null {
    if (!row.user) {
        return {
            kind: "external",
            id: null,
            name: null,
            image: null,
            isViewer: false,
            hidden: false,
        };
    }

    const isViewer = viewer?.id === row.user.id;
    const seesIdentity = isViewer || !!viewer?.isAdmin;
    const hidden = optOutKeys.has(`${row.leagueId}:${row.user.id}`);
    if (hidden && !seesIdentity) return null;
    if (!row.user.publicResultsVisibility && !seesIdentity) {
        return {
            kind: "anonymous",
            id: null,
            name: null,
            image: null,
            isViewer: false,
            hidden: false,
        };
    }
    return {
        kind: "user",
        id: row.user.id,
        name: row.user.name,
        image: row.user.image,
        isViewer,
        hidden,
    };
}

function describeAll(
    rows: ParticipantRow[],
    viewer: LeagueViewer | null,
    optOutKeys: Set<string>,
): LeagueParticipantView[] {
    return rows
        .map((row) => describeParticipant(row, viewer, optOutKeys))
        .filter((view) => view !== null);
}

const LEVEL_SIZE: Record<TerritoryLevel, number> = {
    province: 0,
    community: 1,
    state: 2,
};

export interface EntryPointsRow {
    leagueId: string;
    entryId: string;
    attendancePoints: number;
    timePoints: number;
    counted: boolean;
}

/**
 * Order leagues by where the user really competes. Leagues are nested, so an entry in Barcelona
 * also gives points in Catalonia and Spain and the largest league would nearly always have the
 * highest total. For the order only, each entry counts just in the smallest league it belongs to;
 * leagues left with the same points go from the smallest territory to the largest.
 */
export function sortByOwnActivity<
    T extends { id: string; territoryCode: string },
>(leagues: T[], entryPoints: EntryPointsRow[]): T[] {
    const size = (league: T) =>
        LEVEL_SIZE[getTerritory(league.territoryCode)?.level ?? "state"];
    const smallestFirst = [...leagues].sort((a, b) => size(a) - size(b));

    const points = new Map<string, number>();
    const seenEntries = new Set<string>();
    for (const league of smallestFirst) {
        let sum = 0;
        for (const row of entryPoints) {
            if (row.leagueId !== league.id || seenEntries.has(row.entryId))
                continue;
            seenEntries.add(row.entryId);
            sum += row.attendancePoints + (row.counted ? row.timePoints : 0);
        }
        points.set(league.id, sum);
    }
    return smallestFirst.sort((a, b) => points.get(b.id)! - points.get(a.id)!);
}

/**
 * The active leagues where the viewer has points, for the top of `/leagues`. Shows the viewer's
 * most recent season, so in January last season stays there until the new one has points.
 */
async function getMyLeagues(viewer: LeagueViewer) {
    const active = (await getUserLeagues(viewer.id)).filter(
        ({ league }) => league.status === LeagueStatus.ACTIVE,
    );
    if (active.length === 0) return null;

    const season = Math.max(
        ...active.flatMap(({ seasons }) => seasons.map((s) => s.season)),
    );
    const leagues = active.flatMap(({ league, hidden, seasons }) => {
        const standing = seasons.find((s) => s.season === season);
        return standing ? [{ ...league, hidden, standing }] : [];
    });
    const leagueIds = leagues.map((league) => league.id);
    const [totals, entryPoints, optOutKeys] = await Promise.all([
        getStandingTotals(leagueIds, season),
        getUserEntryPoints(viewer.id, leagueIds, season),
        getLeagueOptOutKeys(leagueIds),
    ]);

    return {
        season,
        final: isSeasonLocked(season),
        leagues: sortByOwnActivity(leagues, entryPoints).map((league) => {
            const { position, totalPoints, competitionsCount } =
                league.standing;
            const rows = totals.filter((row) => row.leagueId === league.id);
            const ahead = rows.filter((row) => row.position < position).at(-1);
            // Someone hidden from the league must not have their points given away by the gap.
            const aheadIsHidden =
                !!ahead?.userId &&
                optOutKeys.has(`${league.id}:${ahead.userId}`);
            return {
                id: league.id,
                name: league.name,
                hidden: league.hidden,
                position,
                totalPoints,
                competitionsCount,
                participantsCount: rows.length,
                pointsToNext:
                    ahead && !aheadIsHidden
                        ? ahead.totalPoints - totalPoints
                        : null,
            };
        }),
    };
}

/** `/leagues`: the viewer's own leagues, then every league with its competition count and leader(s) of the current season. */
export async function getLeaguesOverview(viewer: LeagueViewer | null) {
    const season = currentSeason();
    const [leagues, mine] = await Promise.all([
        listLeaguesWithSeasonSummary(season),
        viewer ? getMyLeagues(viewer) : null,
    ]);
    const leagueIds = leagues.map((league) => league.id);
    const [leaders, optOutKeys] = await Promise.all([
        getSeasonLeaders(leagueIds, season),
        getLeagueOptOutKeys(leagueIds),
    ]);

    return {
        season,
        mine,
        leagues: leagues.map((league) => ({
            id: league.id,
            name: league.name,
            image: league.image_cld_id,
            archived: league.status === LeagueStatus.ARCHIVED,
            competitionsCount: league._count.leagueCompetitions,
            leaders: describeAll(
                leaders.filter((row) => row.leagueId === league.id),
                viewer,
                optOutKeys,
            ),
        })),
    };
}

/** Active leagues of the territories that contain this one (largest last) and of the ones inside it. */
async function getRelatedLeagues(territoryCode: string) {
    const leagues = await listLeagues();
    const toLink = (league: (typeof leagues)[number]) => ({
        id: league.id,
        name: league.name,
    });

    const ancestorCodes: string[] = [];
    for (
        let code = getTerritory(territoryCode)?.parent;
        code;
        code = getTerritory(code)?.parent
    )
        ancestorCodes.push(code);

    return {
        partOf: ancestorCodes.flatMap((code) =>
            leagues
                .filter((league) => league.territoryCode === code)
                .map(toLink),
        ),
        contains: leagues
            .filter(
                (league) =>
                    getTerritory(league.territoryCode)?.parent ===
                    territoryCode,
            )
            .map(toLink),
    };
}

/**
 * `/leagues/[id]`. Without a valid requested season it opens the current one, or the most recent
 * past one while the current year has no competitions yet (January).
 */
export async function getLeaguePage(
    leagueId: string,
    requestedSeason: number | null,
    viewer: LeagueViewer | null,
) {
    const league = await getLeague(leagueId);
    if (!league) return null;

    const now = new Date();
    const current = currentSeason(now);
    const loadCompetitions = (year: number) =>
        getLeagueCompetitions(leagueId, year, [
            LeagueCompetitionStatus.INCLUDED,
        ]);

    const [seasonRows, currentCompetitions, champions, optOutKeys, related] =
        await Promise.all([
            getLeagueSeasons(leagueId),
            loadCompetitions(current),
            getSeasonLeaders([leagueId]),
            getLeagueOptOutKeys([leagueId]),
            getRelatedLeagues(league.territoryCode),
        ]);

    const seasons = [
        ...new Set([current, ...seasonRows.map((row) => row.year)]),
    ].sort((a, b) => b - a);
    const lastPastSeason = seasons.find((year) => isSeasonLocked(year, now));
    const defaultSeason =
        currentCompetitions.length === 0 && lastPastSeason
            ? lastPastSeason
            : current;
    const season =
        requestedSeason !== null && seasons.includes(requestedSeason)
            ? requestedSeason
            : defaultSeason;

    const [competitions, standings, viewerResults] = await Promise.all([
        season === current ? currentCompetitions : loadCompetitions(season),
        getSeasonStandings(leagueId, season),
        viewer ? getViewerResults(leagueId, season, viewer.id) : [],
    ]);

    const competitionViews = competitions.map(({ competition }) => ({
        id: competition.id,
        name: competition.name,
        location: competition.location,
        startDate: competition.startDate,
        categoriesCount: competition._count.categories,
        viewerResults: viewerResults.filter(
            (result) => result.competitionId === competition.id,
        ),
        past:
            competition.status === CompetitionStatus.FINISHED ||
            competition.endDate < now,
    }));

    return {
        league: {
            id: league.id,
            name: league.name,
            description: league.description,
            image: league.image_cld_id,
            archived: league.status === LeagueStatus.ARCHIVED,
            territoryName:
                getTerritory(league.territoryCode)?.name ??
                league.territoryCode,
        },
        ...related,
        season,
        seasons,
        locked: isSeasonLocked(season, now),
        standings: standings.flatMap((row) => {
            const participant = describeParticipant(row, viewer, optOutKeys);
            if (!participant) return [];
            return {
                id: row.id,
                participant,
                position: row.position,
                totalPoints: row.totalPoints,
                timePoints: row.timePoints,
                attendancePoints: row.attendancePoints,
                competitionsCount: row.competitionsCount,
                wins: row.wins,
            };
        }),
        upcoming: competitionViews.filter((competition) => !competition.past),
        past: competitionViews.filter((competition) => competition.past),
        pastSeasons: seasons
            .filter((year) => isSeasonLocked(year, now))
            .map((year) => ({
                year,
                champions: describeAll(
                    champions.filter((row) => row.season === year),
                    viewer,
                    optOutKeys,
                ),
            })),
    };
}

interface CategoryResult {
    finishTime: Date | null;
    nPiecesCompleted: number | null;
}

/** Position in a category: finishers by time, then the rest by pieces. Ties share the position. */
export function positionInCategory(
    result: CategoryResult,
    all: CategoryResult[],
): number {
    const isAhead = (other: CategoryResult) => {
        if (result.finishTime)
            return !!other.finishTime && other.finishTime < result.finishTime;
        return (
            !!other.finishTime ||
            (other.nPiecesCompleted ?? 0) > (result.nPiecesCompleted ?? 0)
        );
    };
    return all.filter(isAhead).length + 1;
}

/** Minutes after the winner, rounded up as the scoring does. 0 for a winner, null if unfinished. */
export function minutesBehindWinner(
    result: CategoryResult,
    all: CategoryResult[],
): number | null {
    if (!result.finishTime) return null;
    const winner = Math.min(
        ...all.flatMap((other) => other.finishTime?.getTime() ?? []),
    );
    return Math.ceil((result.finishTime.getTime() - winner) / 60_000);
}

/** Where the viewer's own points of a season come from: one result per category. */
async function getViewerResults(
    leagueId: string,
    season: number,
    userId: string,
) {
    const rows = await getUserBreakdown(leagueId, season, userId);
    const categoryResults = await getCategoryResults([
        ...new Set(rows.map((row) => row.entry.category.id)),
    ]);

    return rows.map(({ id, entry, attendancePoints, timePoints, counted }) => {
        const { category, finishTime, nPiecesCompleted } = entry;
        const rivals = categoryResults.filter(
            (result) => result.categoryId === category.id,
        );
        return {
            id,
            competitionId: category.competitionId,
            category: { type: category.type, subname: category.subname },
            startTime: category.realStartTime,
            finishTime,
            nPiecesCompleted,
            position: positionInCategory(entry, rivals),
            minutesBehindWinner: minutesBehindWinner(entry, rivals),
            attendancePoints,
            /** Time points that add to the total: 0 when outside the best results of the season. */
            timePoints: counted ? timePoints : 0,
            droppedTimePoints: counted ? 0 : timePoints,
        };
    });
}
