/**
 * Suite seed for the official leagues journey.
 *
 * Creates one finished competition last year and one today, both in Melilla (postal prefix 52), and
 * a winner, a runner-up who hides their name in results, and a third participant. The league itself
 * is created by the test through the admin UI. A territory can only have one league, so a league
 * left by an earlier run against the same database is removed first.
 */
import "dotenv/config";
import {
    createSeedContext,
    createAuthUser,
    createCompetition,
    createEntries,
} from "../seed_utils";
import type { SeedContext, SeededAuthUser } from "../seed_utils";

export const TERRITORY_CODE = "ES-ML";

async function createFinishedCompetition(
    ctx: SeedContext,
    name: string,
    start: Date,
    finishers: SeededAuthUser[],
) {
    const competition = await createCompetition(ctx, {
        name,
        description: "League test competition",
        location: "Melilla",
        country: "ES",
        postalCode: "52001",
        startDate: start,
        endDate: start,
        creatorId: ctx.baseUsers.organizer.id,
        categories: [
            {
                description: "",
                type: "INDIVIDUAL",
                maxPartySize: 1,
                maxParties: 20,
                startTime: start,
                endTime: start,
            },
        ],
    });
    const [category] = competition.categories;
    const entries = await createEntries(
        ctx,
        finishers.map((user) => ({
            categoryId: category.id,
            creatorId: user.id,
            userIds: [user.id],
            status: "CONFIRMED",
        })),
    );

    // Finish 40, 45, 50… minutes after the start.
    for (const [i, entry] of entries.entries()) {
        const finishTime = new Date(start.getTime() + (40 + i * 5) * 60_000);
        await ctx.prisma.entry.update({
            where: { id: entry.id },
            data: { finishTime },
        });
    }
    await ctx.prisma.category.update({
        where: { id: category.id },
        data: { status: "COMPLETE", realStartTime: start },
    });
    await ctx.prisma.competition.update({
        where: { id: competition.id },
        data: { status: "FINISHED" },
    });
    return competition;
}

export default async function seed() {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error("DATABASE_URL is not set");

    const ctx = await createSeedContext(databaseUrl);
    await ctx.prisma.league.deleteMany({
        where: { territoryCode: TERRITORY_CODE },
    });

    const createParticipant = (name: string, email: string) =>
        createAuthUser(ctx, { name, email, password: "league-pass!" });
    const winner = await createParticipant(
        "League Winner",
        "league_winner@test.com",
    );
    const anonymous = await createParticipant(
        "League Secret",
        "league_secret@test.com",
    );
    const third = await createParticipant(
        "League Third",
        "league_third@test.com",
    );
    await ctx.prisma.user.update({
        where: { id: anonymous.id },
        data: { publicResultsVisibility: false },
    });

    const finishers = [winner, anonymous, third];
    const year = new Date().getFullYear();
    const lastYear = await createFinishedCompetition(
        ctx,
        "League Last Year",
        new Date(Date.UTC(year - 1, 5, 1, 10)),
        finishers,
    );
    const thisYear = await createFinishedCompetition(
        ctx,
        "League This Year",
        new Date(),
        finishers,
    );

    return { year, winner, anonymous, third, lastYear, thisYear };
}
