import { LeagueStatus } from '$prisma/enums';
import { computeStandings, getScoringMethod, type ParticipantKey, type ScorableEntry } from '$lib/leagues/scoring';
import {
	getLeague,
	getLeagueCompetitionRowsForCompetition,
	getLeagueSeason,
	getScorableCategories,
	getSeasonsWithExternalParticipantPoints,
	replaceSeasonResults
} from '$lib/database/db_league';

/**
 * A season is locked once its calendar year is over: nothing recalculates it automatically. Only an
 * admin can calculate it explicitly (`syncLeagueCompetitions` with a past season).
 */
export function isSeasonLocked(year: number, now: Date = new Date()): boolean {
	return year < now.getFullYear();
}

export function currentSeason(now: Date = new Date()): number {
	return now.getFullYear();
}

export class SeasonLockedError extends Error {
	constructor(year: number) {
		super(`Season ${year} is locked`);
		this.name = 'SeasonLockedError';
	}
}

export type RecalculationOutcome = 'done' | 'locked' | 'archived' | 'missing';

type ScorableCategory = Awaited<ReturnType<typeof getScorableCategories>>[number];

/**
 * Map Prisma entries to the scoring input. A claimed external participant counts for the user who
 * claimed it; an unclaimed one keeps its own identity. A user listed twice on the same entry (as
 * user and as claimer) is counted once.
 */
export function toScorableEntries(category: ScorableCategory): ScorableEntry[] {
	return category.entries.map((entry) => {
		const seen = new Set<string>();
		const participants: ParticipantKey[] = [];
		const add = (key: ParticipantKey) => {
			const id = key.userId !== undefined ? `u:${key.userId}` : `x:${key.externalParticipantId}`;
			if (seen.has(id)) return;
			seen.add(id);
			participants.push(key);
		};
		for (const user of entry.users) add({ userId: user.id });
		for (const ext of entry.externalParticipants) {
			add(ext.claimedById ? { userId: ext.claimedById } : { externalParticipantId: ext.id });
		}
		return {
			entryId: entry.id,
			categoryId: category.id,
			competitionId: category.competitionId,
			participants,
			finishTime: entry.finishTime,
			nPiecesCompleted: entry.nPiecesCompleted
		};
	});
}

/**
 * Rebuild one league season from scratch: every COMPLETE category of every INCLUDED competition
 * goes through the league's scoring method and the stored standings are replaced atomically.
 *
 * Locked seasons are skipped unless `allowLocked` is set, which only the explicit admin backfill
 * does. A locked season that was already calculated keeps the scoring method it was scored with.
 */
export async function recalculateSeason(
	leagueId: string,
	year: number,
	options: { allowLocked?: boolean } = {}
): Promise<RecalculationOutcome> {
	const locked = isSeasonLocked(year);
	if (locked && !options.allowLocked) return 'locked';

	const league = await getLeague(leagueId);
	if (!league) return 'missing';
	if (league.status === LeagueStatus.ARCHIVED) return 'archived';

	const scoredWith = locked ? (await getLeagueSeason(leagueId, year))?.scoringMethod : undefined;
	const scoringMethod = scoredWith ?? league.scoringMethod;

	const categories = await getScorableCategories(leagueId, year);
	const rows = computeStandings(getScoringMethod(scoringMethod), categories.map(toScorableEntries));

	await replaceSeasonResults(leagueId, year, scoringMethod, rows);
	return 'done';
}

/**
 * Recalculate every league season a competition is linked to (any status: an opted-out or excluded
 * competition must disappear from the standings too). Never throws: callers run this after their
 * own transaction committed, and a standings failure must not undo the domain mutation.
 */
export async function recalculateLeaguesForCompetition(competitionId: number): Promise<void> {
	try {
		const rows = await getLeagueCompetitionRowsForCompetition(competitionId);
		for (const row of rows) {
			await recalculateSeason(row.leagueId, row.season);
		}
	} catch (error) {
		console.error(`league-standings: recalculation failed for competition ${competitionId}`, error);
	}
}

/** After external participants are claimed, move their points to the claiming user. */
export async function recalculateSeasonsForExternalParticipants(externalParticipantIds: string[]): Promise<void> {
	try {
		const seasons = await getSeasonsWithExternalParticipantPoints(externalParticipantIds);
		for (const { leagueId, season } of seasons) {
			await recalculateSeason(leagueId, season);
		}
	} catch (error) {
		console.error('league-standings: recalculation after claim failed', error);
	}
}
