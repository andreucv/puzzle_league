import { describe, it, expect, vi } from "vitest";
import { prismaMock, mockFn } from "$tests/mocks/prisma";

vi.mock("$lib/database/create_prisma_client", () => ({
    prisma: prismaMock,
    accelerateEnabled: false,
}));

import {
    describeParticipant,
    getLeaguePage,
    getLeagueParticipantPage,
    positionInCategory,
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
            id: "x1",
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
});

describe("getLeagueParticipantPage", () => {
    it("is not found for a hidden or anonymous participant, but opens for themself", async () => {
        mockFn(prismaMock.league.findUnique).mockResolvedValue(league);
        mockFn(prismaMock.leagueEntryPoints.findMany).mockResolvedValue([]);
        const optOuts = mockFn(prismaMock.leagueParticipantOptOut.findMany);
        const standing = mockFn(prismaMock.leagueStanding.findFirst);

        standing.mockResolvedValue(row("u1", { visible: false }));
        optOuts.mockResolvedValue([]);
        expect(
            await getLeagueParticipantPage("L1", YEAR, "u1", null),
        ).toBeNull();

        standing.mockResolvedValue(row("u1"));
        optOuts.mockResolvedValue([{ leagueId: "L1", userId: "u1" }]);
        expect(
            await getLeagueParticipantPage("L1", YEAR, "u1", null),
        ).toBeNull();
        expect(
            await getLeagueParticipantPage("L1", YEAR, "u1", {
                id: "u1",
                isAdmin: false,
            }),
        ).not.toBeNull();
    });
});
