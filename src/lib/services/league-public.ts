import {
    CompetitionStatus,
    LeagueCompetitionStatus,
    LeagueStatus,
    Role,
} from "$prisma/enums";
import { getTerritory } from "$lib/leagues/territories";
import {
    getCategoryResults,
    getLeague,
    getLeagueCompetitions,
    getLeagueOptOutKeys,
    getLeagueSeasons,
    getParticipantBreakdown,
    getParticipantStanding,
    getSeasonLeaders,
    getSeasonStandings,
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
    /** Id for the points breakdown link; null when the viewer may not open it. */
    id: string | null;
    name: string | null;
    image: string | null;
    isViewer: boolean;
    /** Hidden from the public (only ever true for the user themself and admins). */
    hidden: boolean;
}

interface ParticipantRow {
    leagueId: string;
    externalParticipantId: string | null;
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
            id: row.externalParticipantId,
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

/** `/leagues`: every league with its competition count and leader(s) of the current season. */
export async function getLeaguesOverview(viewer: LeagueViewer | null) {
    const season = currentSeason();
    const leagues = await listLeaguesWithSeasonSummary(season);
    const leagueIds = leagues.map((league) => league.id);
    const [leaders, optOutKeys] = await Promise.all([
        getSeasonLeaders(leagueIds, season),
        getLeagueOptOutKeys(leagueIds),
    ]);

    return {
        season,
        leagues: leagues.map((league) => ({
            id: league.id,
            name: league.name,
            image: league.image_cld_id,
            archived: league.status === LeagueStatus.ARCHIVED,
            territoryName:
                getTerritory(league.territoryCode)?.name ??
                league.territoryCode,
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

    const [competitions, standings] = await Promise.all([
        season === current ? currentCompetitions : loadCompetitions(season),
        getSeasonStandings(leagueId, season),
    ]);

    const competitionViews = competitions.map(({ competition }) => ({
        id: competition.id,
        name: competition.name,
        location: competition.location,
        startDate: competition.startDate,
        categoriesCount: competition._count.categories,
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
        scoringMethod:
            seasonRows.find((row) => row.year === season)?.scoringMethod ??
            league.scoringMethod,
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

/**
 * `/leagues/[id]/[year]/[participant]`: where one participant's points come from. Null (404) when
 * there is no such standing, or when the viewer may not know whose it is.
 */
export async function getLeagueParticipantPage(
    leagueId: string,
    season: number,
    participantId: string,
    viewer: LeagueViewer | null,
) {
    const [league, standing] = await Promise.all([
        getLeague(leagueId),
        getParticipantStanding(leagueId, season, participantId),
    ]);
    if (!league || !standing) return null;

    const participant = describeParticipant(
        standing,
        viewer,
        await getLeagueOptOutKeys([leagueId]),
    );
    if (!participant || participant.kind === "anonymous") return null;

    const rows = await getParticipantBreakdown(
        leagueId,
        season,
        standing.userId
            ? { userId: standing.userId }
            : { externalParticipantId: participantId },
    );
    const categoryResults = await getCategoryResults([
        ...new Set(rows.map((row) => row.entry.category.id)),
    ]);

    return {
        league: { id: league.id, name: league.name },
        season,
        participant,
        totals: {
            position: standing.position,
            totalPoints: standing.totalPoints,
            timePoints: standing.timePoints,
            attendancePoints: standing.attendancePoints,
        },
        results: rows.map(
            ({ id, entry, attendancePoints, timePoints, counted }) => ({
                id,
                competition: entry.category.competition,
                category: {
                    type: entry.category.type,
                    subname: entry.category.subname,
                },
                startTime: entry.category.realStartTime,
                finishTime: entry.finishTime,
                nPiecesCompleted: entry.nPiecesCompleted,
                position: positionInCategory(
                    entry,
                    categoryResults.filter(
                        (result) => result.categoryId === entry.category.id,
                    ),
                ),
                attendancePoints,
                timePoints,
                counted,
            }),
        ),
    };
}
