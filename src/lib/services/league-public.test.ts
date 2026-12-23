import { describe, it, expect, vi } from "vitest";
import { prismaMock, mockFn } from "$tests/mocks/prisma";

vi.mock("$lib/database/create_prisma_client", () => ({
    prisma: prismaMock,
    accelerateEnabled: false,
}));

import {
    describeParticipant,
    getLeaguePage,
    getLeaguesOverview,
    minutesBehindWinner,
    positionInCategory,
    sortByOwnActivity,
} from "./league-public";

const YEAR = new Date().getFullYear();
const league = {
    id: "L1",
    name: "Lliga de Catalunya",
    territoryCode: "ES-CT",
    status: "ACTIVE",
    scoringMethod: "SINGULARMENTS_TIME_GAP",
};

function row(
    userId: string | null,
    options: { visible?: boolean; position?: number } = {},
) {
    return {
        id: `s-${userId ?? "ext"}`,
        leagueId: "L1",
        season: YEAR,
        position: options.position ?? 1,
        userId,
        externalParticipantId: userId ? null : "x1",
        user: userId
            ? {
                  id: userId,
                  name: `Name ${userId}`,
                  image: null,
                  publicResultsVisibility: options.visible ?? true,
              }
            : null,
    };
}

describe("describeParticipant", () => {
    const none = new Set<string>();
    const other = { id: "other", isAdmin: false };
    const admin = { id: "admin", isAdmin: true };

    it("never names an unclaimed external participant", () => {
        expect(describeParticipant(row(null), admin, none)).toMatchObject({
            kind: "external",
            id: null,
            name: null,
        });
    });

    it("sends neither name nor id of a user who hides their results", () => {
        const secret = row("u1", { visible: false });
        for (const viewer of [null, other]) {
            const view = describeParticipant(secret, viewer, none);
            expect(view?.kind).toBe("anonymous");
            expect(JSON.stringify(view)).not.toContain("u1");
        }
        expect(describeParticipant(secret, admin, none)).toMatchObject({
            kind: "user",
            name: "Name u1",
        });
        expect(
            describeParticipant(secret, { id: "u1", isAdmin: false }, none),
        ).toMatchObject({ name: "Name u1", isViewer: true });
    });

    it("leaves out a user hidden from this league, except for themself and admins", () => {
        const hidden = new Set(["L1:u1"]);
        expect(describeParticipant(row("u1"), null, hidden)).toBeNull();
        expect(describeParticipant(row("u1"), other, hidden)).toBeNull();
        expect(
            describeParticipant(
                row("u1"),
                { id: "u1", isAdmin: false },
                hidden,
            ),
        ).toMatchObject({ hidden: true });
        expect(describeParticipant(row("u1"), admin, hidden)).toMatchObject({
            hidden: true,
        });
        expect(
            describeParticipant(row("u1"), null, new Set(["L2:u1"])),
        ).not.toBeNull();
    });
});

describe("positionInCategory", () => {
    it("ranks finishers by time, then the rest by pieces, sharing ties", () => {
        const first = { finishTime: new Date(1000), nPiecesCompleted: null };
        const second = { finishTime: new Date(2000), nPiecesCompleted: null };
        const most = { finishTime: null, nPiecesCompleted: 400 };
        const tied = { finishTime: null, nPiecesCompleted: 400 };
        const least = { finishTime: null, nPiecesCompleted: 10 };
        const all = [least, second, tied, first, most];
        expect(
            [first, second, most, tied, least].map((r) =>
                positionInCategory(r, all),
            ),
        ).toEqual([1, 2, 3, 3, 5]);
    });
});

describe("minutesBehindWinner", () => {
    it("rounds up like the scoring, is 0 for a winner and null when unfinished", () => {
        const at = (ms: number) => ({
            finishTime: new Date(ms),
            nPiecesCompleted: null,
        });
        const unfinished = { finishTime: null, nPiecesCompleted: 300 };
        const all = [at(60_000), at(121_000), unfinished];
        expect(all.map((r) => minutesBehindWinner(r, all))).toEqual([
            0,
            2,
            null,
        ]);
    });
});

const points = (leagueId: string, entryId: string, timePoints: number) => ({
    leagueId,
    entryId,
    timePoints,
    attendancePoints: 6,
    counted: true,
});

describe("sortByOwnActivity", () => {
    const spain = { id: "ES", territoryCode: "ES" };
    const catalonia = { id: "CT", territoryCode: "ES-CT" };
    const madrid = { id: "MD", territoryCode: "ES-MD" };

    it("puts the league where the user competes most before the one containing it", () => {
        const rows = [
            points("CT", "a", 50),
            points("ES", "a", 50),
            points("CT", "b", 50),
            points("ES", "b", 50),
            points("MD", "c", 50),
            points("ES", "c", 50),
        ];
        expect(
            sortByOwnActivity([spain, madrid, catalonia], rows).map(
                (l) => l.id,
            ),
        ).toEqual(["CT", "MD", "ES"]);
    });

    it("puts the larger league first when most points come from outside the smaller one", () => {
        const rows = [
            points("CT", "a", 10),
            points("ES", "a", 10),
            points("ES", "b", 50),
        ];
        expect(
            sortByOwnActivity([catalonia, spain], rows).map((l) => l.id),
        ).toEqual(["ES", "CT"]);
    });
});

describe("getLeaguesOverview", () => {
    const viewer = { id: "me", isAdmin: false };
    const standing = (season: number) => ({
        season,
        position: 2,
        totalPoints: 90,
        competitionsCount: 3,
        league,
    });
    const totals = [
        { leagueId: "L1", userId: "u1", position: 1, totalPoints: 100 },
        { leagueId: "L1", userId: "me", position: 2, totalPoints: 90 },
    ];

    function mockOverview(standings: unknown[], hidden: string[] = []) {
        mockFn(prismaMock.league.findMany).mockResolvedValue([
            { ...league, _count: { leagueCompetitions: 4 } },
        ]);
        mockFn(prismaMock.leagueEntryPoints.findMany).mockResolvedValue([]);
        mockFn(prismaMock.leagueParticipantOptOut.findMany).mockResolvedValue(
            hidden.map((userId) => ({ leagueId: "L1", userId })),
        );
        mockFn(prismaMock.leagueStanding.findMany).mockImplementation(((args: {
            where: { userId?: string; position?: number };
        }) =>
            Promise.resolve(
                args.where.userId
                    ? standings
                    : args.where.position
                      ? []
                      : totals,
            )) as never);
    }

    it("has no own leagues for an anonymous visitor or someone without points", async () => {
        mockOverview([]);
        expect((await getLeaguesOverview(null)).mine).toBeNull();
        expect((await getLeaguesOverview(viewer)).mine).toBeNull();
    });

    it("shows the viewer's position, points and gap", async () => {
        mockOverview([standing(YEAR), standing(YEAR - 1)]);
        const { mine } = await getLeaguesOverview(viewer);
        expect(mine).toMatchObject({ season: YEAR, final: false });
        expect(mine?.leagues).toMatchObject([
            {
                id: "L1",
                position: 2,
                totalPoints: 90,
                participantsCount: 2,
                pointsToNext: 10,
            },
        ]);
    });

    it("keeps last season until the new one has points", async () => {
        mockOverview([standing(YEAR - 1)]);
        expect((await getLeaguesOverview(viewer)).mine).toMatchObject({
            season: YEAR - 1,
            final: true,
        });
    });

    it("does not reveal the points of someone hidden from the league", async () => {
        mockOverview([standing(YEAR)], ["u1"]);
        const { mine } = await getLeaguesOverview(viewer);
        expect(mine?.leagues[0].pointsToNext).toBeNull();
    });
});

describe("getLeaguePage", () => {
    function mockLeague(seasonYears: number[], standings: unknown[]) {
        mockFn(prismaMock.league.findUnique).mockResolvedValue(league);
        mockFn(prismaMock.league.findMany).mockResolvedValue([
            league,
            {
                ...league,
                id: "L-ES",
                name: "Liga de España",
                territoryCode: "ES",
            },
            {
                ...league,
                id: "L-B",
                name: "Lliga de Barcelona",
                territoryCode: "ES-B",
            },
        ]);
        mockFn(prismaMock.leagueSeason.findMany).mockResolvedValue(
            seasonYears.map((year) => ({
                year,
                scoringMethod: "SINGULARMENTS_TIME_GAP",
            })),
        );
        mockFn(prismaMock.leagueCompetition.findMany).mockResolvedValue([]);
        mockFn(prismaMock.leagueStanding.findMany).mockResolvedValue(standings);
        mockFn(prismaMock.leagueParticipantOptOut.findMany).mockResolvedValue([
            { leagueId: "L1", userId: "u1" },
        ]);
    }

    it("opens last season while the current year is empty, unless the current one is requested", async () => {
        mockLeague([YEAR, YEAR - 1], []);
        expect((await getLeaguePage("L1", null, null))?.season).toBe(YEAR - 1);
        expect((await getLeaguePage("L1", YEAR, null))?.season).toBe(YEAR);
        expect((await getLeaguePage("L1", 1999, null))?.season).toBe(YEAR - 1);
    });

    it("keeps positions when a hidden participant is left out and links related leagues", async () => {
        mockLeague(
            [],
            [row("u1", { position: 1 }), row("u2", { position: 2 })],
        );
        const page = await getLeaguePage("L1", null, null);
        expect(
            page?.standings.map((s) => [s.position, s.participant.name]),
        ).toEqual([[2, "Name u2"]]);
        expect(page?.partOf).toEqual([{ id: "L-ES", name: "Liga de España" }]);
        expect(page?.contains).toEqual([
            { id: "L-B", name: "Lliga de Barcelona" },
        ]);
    });

    it("adds the viewer's own results to each competition, and nothing for a visitor", async () => {
        const competition = (id: number) => ({
            competition: {
                id,
                name: `Competition ${id}`,
                location: "",
                startDate: new Date(),
                endDate: new Date(),
                status: "FINISHED",
                _count: { categories: 1 },
            },
        });
        const entryPoints = (
            id: string,
            categoryId: number,
            counted: boolean,
        ) => ({
            id,
            attendancePoints: 6,
            timePoints: 58,
            counted,
            entry: {
                finishTime: new Date(120_000),
                nPiecesCompleted: null,
                category: {
                    id: categoryId,
                    type: "INDIVIDUAL",
                    subname: null,
                    realStartTime: new Date(0),
                    competitionId: 1,
                },
            },
        });
        mockLeague([], [row("me")]);
        mockFn(prismaMock.leagueCompetition.findMany).mockResolvedValue([
            competition(1),
            competition(2),
        ]);
        const breakdown = mockFn(prismaMock.leagueEntryPoints.findMany);
        breakdown.mockResolvedValue([
            entryPoints("a", 10, true),
            entryPoints("b", 11, false),
        ]);
        mockFn(prismaMock.entry.findMany).mockResolvedValue([
            { categoryId: 10, finishTime: new Date(0), nPiecesCompleted: null },
            {
                categoryId: 10,
                finishTime: new Date(120_000),
                nPiecesCompleted: null,
            },
            {
                categoryId: 11,
                finishTime: new Date(120_000),
                nPiecesCompleted: null,
            },
        ]);

        const mine = await getLeaguePage("L1", YEAR, {
            id: "me",
            isAdmin: false,
        });
        expect(mine?.past.map((c) => c.viewerResults)).toMatchObject([
            [
                {
                    position: 2,
                    minutesBehindWinner: 2,
                    timePoints: 58,
                    droppedTimePoints: 0,
                },
                {
                    position: 1,
                    minutesBehindWinner: 0,
                    timePoints: 0,
                    droppedTimePoints: 58,
                },
            ],
            [],
        ]);

        breakdown.mockClear();
        const visitor = await getLeaguePage("L1", YEAR, null);
        expect(visitor?.past.map((c) => c.viewerResults)).toEqual([[], []]);
        expect(breakdown).not.toHaveBeenCalled();
    });
});
