import { prisma } from '$lib/database/create_prisma_client';
import {
	CategoryStatus,
	CompetitionStatus,
	LeagueCompetitionStatus,
	LeagueStatus,
	RegistrationStatus,
	type ScoringMethod
} from '$prisma/enums';
import type { Prisma } from '$prisma/client';
import type { StandingRow } from '$lib/leagues/scoring';
import { SPAIN_CODE } from '$lib/leagues/territories';

// ---------------------------------------------------------------------------
// Leagues (admin CRUD)
// ---------------------------------------------------------------------------

export interface LeagueInput {
	name: string;
	description?: string | null;
	image_cld_id?: string | null;
	territoryCode: string;
	scoringMethod: ScoringMethod;
}

export async function createLeague(data: LeagueInput) {
	return prisma.league.create({ data });
}

export async function updateLeague(
	leagueId: string,
	data: Partial<Pick<LeagueInput, 'name' | 'description' | 'image_cld_id' | 'scoringMethod'>> & { status?: LeagueStatus }
) {
	return prisma.league.update({ where: { id: leagueId }, data });
}

export async function getLeague(leagueId: string) {
	return prisma.league.findUnique({ where: { id: leagueId } });
}

export async function getLeagueByTerritory(territoryCode: string) {
	return prisma.league.findUnique({ where: { territoryCode } });
}

export async function listLeagues(options: { includeArchived?: boolean } = {}) {
	return prisma.league.findMany({
		where: options.includeArchived ? undefined : { status: LeagueStatus.ACTIVE },
		orderBy: [{ status: 'asc' }, { name: 'asc' }]
	});
}

/** Admin list: every league with its competition count and last calculation for one season. */
export async function listLeaguesWithSeasonSummary(season: number) {
	return prisma.league.findMany({
		orderBy: [{ status: 'asc' }, { name: 'asc' }],
		include: {
			_count: { select: { leagueCompetitions: { where: { season, status: LeagueCompetitionStatus.INCLUDED } } } },
			seasons: { where: { year: season }, select: { calculatedAt: true } }
		}
	});
}

export async function getActiveLeaguesForTerritories(territoryCodes: string[]) {
	if (territoryCodes.length === 0) return [];
	return prisma.league.findMany({ where: { status: LeagueStatus.ACTIVE, territoryCode: { in: territoryCodes } } });
}

export async function getLeagueSeasons(leagueId: string) {
	return prisma.leagueSeason.findMany({ where: { leagueId }, orderBy: { year: 'desc' } });
}

export async function getLeagueSeason(leagueId: string, year: number) {
	return prisma.leagueSeason.findUnique({ where: { leagueId_year: { leagueId, year } } });
}

// ---------------------------------------------------------------------------
// Competition inclusion
// ---------------------------------------------------------------------------

export async function getLeagueCompetitionRowsForCompetition(competitionId: number) {
	return prisma.leagueCompetition.findMany({ where: { competitionId }, include: { league: true } });
}

export async function getLeagueCompetitions(leagueId: string, season: number, statuses?: LeagueCompetitionStatus[]) {
	return prisma.leagueCompetition.findMany({
		where: { leagueId, season, ...(statuses ? { status: { in: statuses } } : {}) },
		include: {
			competition: {
				select: {
					id: true,
					name: true,
					startDate: true,
					endDate: true,
					status: true,
					location: true,
					image_cld_id: true,
					creatorId: true,
					_count: { select: { categories: true } }
				}
			}
		},
		orderBy: { competition: { startDate: 'asc' } }
	});
}

export async function getLeagueCompetition(leagueId: string, competitionId: number) {
	return prisma.leagueCompetition.findUnique({ where: { leagueId_competitionId: { leagueId, competitionId } } });
}

export async function createLeagueCompetition(leagueId: string, competitionId: number, season: number) {
	return prisma.leagueCompetition.create({ data: { leagueId, competitionId, season } });
}

/** Every competition link of one league, in any season and status (league-side sync). */
export async function getLeagueCompetitionLinks(leagueId: string) {
	return prisma.leagueCompetition.findMany({ where: { leagueId }, select: { id: true, competitionId: true, season: true } });
}

export async function createLeagueCompetitions(leagueId: string, competitionIds: number[], season: number) {
	if (competitionIds.length === 0) return;
	await prisma.leagueCompetition.createMany({
		data: competitionIds.map((competitionId) => ({ leagueId, competitionId, season })),
		skipDuplicates: true
	});
}

export async function updateLeagueCompetition(
	id: string,
	data: { season?: number; status?: LeagueCompetitionStatus; reason?: string | null }
) {
	return prisma.leagueCompetition.update({ where: { id }, data });
}

export async function deleteLeagueCompetitions(ids: string[]) {
	if (ids.length === 0) return;
	await prisma.leagueCompetition.deleteMany({ where: { id: { in: ids } } });
}

/**
 * Non-cancelled competitions in Spain whose postal code starts with one of the prefixes and whose
 * start date falls in `year`. Used to seed a league and to preview "N competitions would count".
 */
export async function findCompetitionsInTerritory(postalPrefixes: string[], year: number) {
	return prisma.competition.findMany({
		where: {
			country: SPAIN_CODE,
			status: { not: CompetitionStatus.CANCELLED },
			startDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
			OR: postalPrefixes.map((prefix) => ({ postalCode: { startsWith: prefix } }))
		},
		select: {
			id: true,
			name: true,
			country: true,
			postalCode: true,
			creatorId: true,
			coorganizerAssignments: { select: { userId: true } }
		}
	});
}

/** Postal codes of every non-cancelled Spanish competition of a season (admin territory preview). */
export async function listSpanishCompetitionPostalCodes(year: number) {
	return prisma.competition.findMany({
		where: {
			country: SPAIN_CODE,
			status: { not: CompetitionStatus.CANCELLED },
			startDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) }
		},
		select: { postalCode: true }
	});
}

export async function getCompetitionForLeagueSync(competitionId: number) {
	return prisma.competition.findUnique({
		where: { id: competitionId },
		select: {
			id: true,
			name: true,
			country: true,
			postalCode: true,
			startDate: true,
			status: true,
			creatorId: true,
			coorganizerAssignments: { select: { userId: true } }
		}
	});
}

// ---------------------------------------------------------------------------
// Standings
// ---------------------------------------------------------------------------

/** COMPLETE categories (with CONFIRMED entries and their participants) of INCLUDED competitions. */
export async function getScorableCategories(leagueId: string, season: number) {
	return prisma.category.findMany({
		where: {
			status: CategoryStatus.COMPLETE,
			competition: {
				leagueCompetitions: { some: { leagueId, season, status: LeagueCompetitionStatus.INCLUDED } }
			}
		},
		select: {
			id: true,
			competitionId: true,
			entries: {
				where: { status: RegistrationStatus.CONFIRMED },
				select: {
					id: true,
					finishTime: true,
					nPiecesCompleted: true,
					users: { select: { id: true } },
					externalParticipants: { select: { id: true, claimedById: true } }
				}
			}
		}
	});
}

/** Atomically replace a season's standings and breakdown rows and stamp the LeagueSeason. */
export async function replaceSeasonResults(leagueId: string, season: number, scoringMethod: ScoringMethod, rows: StandingRow[]) {
	const standings: Prisma.LeagueStandingCreateManyInput[] = rows.map((row) => ({
		leagueId,
		season,
		userId: row.participant.userId ?? null,
		externalParticipantId: row.participant.externalParticipantId ?? null,
		position: row.position,
		totalPoints: row.totalPoints,
		attendancePoints: row.attendancePoints,
		timePoints: row.timePoints,
		competitionsCount: row.competitionsCount,
		wins: row.wins
	}));

	const entryPoints: Prisma.LeagueEntryPointsCreateManyInput[] = rows.flatMap((row) =>
		row.results.map((result) => ({
			leagueId,
			season,
			entryId: result.entryId,
			userId: result.participant.userId ?? null,
			externalParticipantId: result.participant.externalParticipantId ?? null,
			attendancePoints: result.attendancePoints,
			timePoints: result.timePoints,
			counted: result.counted
		}))
	);

	await prisma.$transaction(async (tx) => {
		await tx.leagueEntryPoints.deleteMany({ where: { leagueId, season } });
		await tx.leagueStanding.deleteMany({ where: { leagueId, season } });
		if (standings.length > 0) await tx.leagueStanding.createMany({ data: standings });
		if (entryPoints.length > 0) await tx.leagueEntryPoints.createMany({ data: entryPoints });
		await tx.leagueSeason.upsert({
			where: { leagueId_year: { leagueId, year: season } },
			create: { leagueId, year: season, scoringMethod },
			update: { scoringMethod, calculatedAt: new Date() }
		});
	});
}

export async function getSeasonStandings(leagueId: string, season: number) {
	return prisma.leagueStanding.findMany({
		where: { leagueId, season },
		include: {
			user: { select: { id: true, name: true, image: true, publicResultsVisibility: true } },
			externalParticipant: { select: { id: true } }
		},
		orderBy: [{ position: 'asc' }, { user: { name: 'asc' } }]
	});
}

/** The entries that gave one user points in a season, with the result of each. */
export async function getUserBreakdown(leagueId: string, season: number, userId: string) {
	return prisma.leagueEntryPoints.findMany({
		where: { leagueId, season, userId },
		include: {
			entry: {
				select: {
					finishTime: true,
					nPiecesCompleted: true,
					category: { select: { id: true, subname: true, type: true, realStartTime: true, competitionId: true } }
				}
			}
		},
		orderBy: { entry: { category: { startTime: 'asc' } } }
	});
}

/** First-placed rows (several on a tie) of the given leagues, for one season or for all of them. */
export async function getSeasonLeaders(leagueIds: string[], season?: number) {
	if (leagueIds.length === 0) return [];
	return prisma.leagueStanding.findMany({
		where: { leagueId: { in: leagueIds }, position: 1, ...(season === undefined ? {} : { season }) },
		include: {
			user: { select: { id: true, name: true, image: true, publicResultsVisibility: true } },
			externalParticipant: { select: { id: true } }
		}
	});
}

/** Position and points of every participant of the given leagues in one season, best first. */
export async function getStandingTotals(leagueIds: string[], season: number) {
	return prisma.leagueStanding.findMany({
		where: { leagueId: { in: leagueIds }, season },
		select: { leagueId: true, userId: true, position: true, totalPoints: true },
		orderBy: { position: 'asc' }
	});
}

/** The points one user got from each entry, in every one of the given leagues where it counts. */
export async function getUserEntryPoints(userId: string, leagueIds: string[], season: number) {
	return prisma.leagueEntryPoints.findMany({
		where: { userId, leagueId: { in: leagueIds }, season },
		select: { leagueId: true, entryId: true, attendancePoints: true, timePoints: true, counted: true }
	});
}

/** Results of the CONFIRMED entries of some categories, to work out positions within each one. */
export async function getCategoryResults(categoryIds: number[]) {
	if (categoryIds.length === 0) return [];
	return prisma.entry.findMany({
		where: { categoryId: { in: categoryIds }, status: RegistrationStatus.CONFIRMED },
		select: { categoryId: true, finishTime: true, nPiecesCompleted: true }
	});
}

/** Distinct (leagueId, season) pairs in which these external participants currently hold points. */
export async function getSeasonsWithExternalParticipantPoints(externalParticipantIds: string[]) {
	if (externalParticipantIds.length === 0) return [];
	const rows = await prisma.leagueEntryPoints.findMany({
		where: { externalParticipantId: { in: externalParticipantIds } },
		select: { leagueId: true, season: true },
		distinct: ['leagueId', 'season']
	});
	return rows;
}

// ---------------------------------------------------------------------------
// Participant opt-out
// ---------------------------------------------------------------------------

export async function getUserLeagueOptOuts(userId: string) {
	return prisma.leagueParticipantOptOut.findMany({ where: { userId }, select: { leagueId: true } });
}

export async function setLeagueOptOut(leagueId: string, userId: string, hidden: boolean) {
	if (hidden) {
		await prisma.leagueParticipantOptOut.upsert({
			where: { leagueId_userId: { leagueId, userId } },
			create: { leagueId, userId },
			update: {}
		});
	} else {
		await prisma.leagueParticipantOptOut.deleteMany({ where: { leagueId, userId } });
	}
}

/** `leagueId:userId` keys of the users hidden from each of the given leagues. */
export async function getLeagueOptOutKeys(leagueIds: string[]) {
	const rows = await prisma.leagueParticipantOptOut.findMany({
		where: { leagueId: { in: leagueIds } },
		select: { leagueId: true, userId: true }
	});
	return new Set(rows.map((r) => `${r.leagueId}:${r.userId}`));
}

/** Leagues in which the user has a standing in any season, for the profile "Leagues" section. */
export async function getUserLeagues(userId: string) {
	const standings = await prisma.leagueStanding.findMany({
		where: { userId },
		select: { season: true, position: true, totalPoints: true, competitionsCount: true, league: { select: { id: true, name: true, territoryCode: true, status: true } } },
		orderBy: [{ league: { name: 'asc' } }, { season: 'desc' }]
	});
	const optOuts = await getUserLeagueOptOuts(userId);
	const hidden = new Set(optOuts.map((o) => o.leagueId));

	const byLeague = new Map<string, { league: (typeof standings)[number]['league']; hidden: boolean; seasons: { season: number; position: number; totalPoints: number; competitionsCount: number }[] }>();
	for (const s of standings) {
		const existing = byLeague.get(s.league.id) ?? { league: s.league, hidden: hidden.has(s.league.id), seasons: [] };
		existing.seasons.push({ season: s.season, position: s.position, totalPoints: s.totalPoints, competitionsCount: s.competitionsCount });
		byLeague.set(s.league.id, existing);
	}
	return [...byLeague.values()];
}
