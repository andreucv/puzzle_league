import { CompetitionStatus, LeagueCompetitionStatus, LeagueStatus } from '$prisma/enums';
import { getTerritory, hasValidSpanishPostalCode, territoriesForPostalCode } from '$lib/leagues/territories';
import {
	createLeagueCompetition,
	createLeagueCompetitions,
	deleteLeagueCompetitions,
	findCompetitionsInTerritory,
	getActiveLeaguesForTerritories,
	getCompetitionForLeagueSync,
	getLeague,
	getLeagueCompetition,
	getLeagueCompetitionLinks,
	getLeagueCompetitionRowsForCompetition,
	updateLeagueCompetition
} from '$lib/database/db_league';
import { dispatchNotifications } from '$lib/notifications/dispatcher';
import { notificationsForLeagueExclusion, notificationsForLeagueInclusion } from '$lib/notifications/league_notifications';
import { currentSeason, isSeasonLocked, recalculateSeason, SeasonLockedError, type RecalculationOutcome } from './league-standings';

export class LeagueCompetitionNotFoundError extends Error {
	constructor() {
		super('The competition is not linked to this league');
		this.name = 'LeagueCompetitionNotFoundError';
	}
}

export class CompetitionExcludedError extends Error {
	constructor() {
		super('The competition was excluded from this league by an admin');
		this.name = 'CompetitionExcludedError';
	}
}

/** Season of a competition: the calendar year of its start date (UTC, as stored). */
export function seasonOf(startDate: Date): number {
	return startDate.getUTCFullYear();
}

type SeasonKey = `${string}:${number}`;

async function recalculateAll(seasons: Set<SeasonKey>): Promise<void> {
	for (const key of seasons) {
		const [leagueId, season] = key.split(':');
		await recalculateSeason(leagueId, Number(season));
	}
}

/**
 * Make a competition's LeagueCompetition rows match the active leagues whose territory contains
 * it. New matches are created as INCLUDED (and the organizers notified); rows of active leagues
 * that no longer match (postal code / country moved, competition cancelled) are deleted; rows that
 * still match keep their status (an opt-out survives a date edit) and get their season refreshed.
 * Rows of archived leagues are left untouched, and a competition of a locked season is not added
 * (only the admin backfill does that). Every affected league season is recalculated.
 */
export async function syncCompetitionLeagues(competitionId: number): Promise<void> {
	const affected = new Set<SeasonKey>();
	const competition = await getCompetitionForLeagueSync(competitionId);
	if (!competition) return;

	const matching =
		competition.status === CompetitionStatus.CANCELLED
			? []
			: territoriesForPostalCode(competition.country, competition.postalCode).map((t) => t.code);
	const wantedLeagues = await getActiveLeaguesForTerritories(matching);
	const wantedIds = new Set(wantedLeagues.map((l) => l.id));
	const season = seasonOf(competition.startDate);

	const existing = await getLeagueCompetitionRowsForCompetition(competitionId);
	const existingByLeague = new Map(existing.map((row) => [row.leagueId, row]));

	// Create missing rows and notify the organizers.
	for (const league of wantedLeagues) {
		if (existingByLeague.has(league.id) || isSeasonLocked(season)) continue;
		await createLeagueCompetition(league.id, competitionId, season);
		affected.add(`${league.id}:${season}`);
		await dispatchNotifications(notificationsForLeagueInclusion(competition, league));
	}

	// Remove rows of active leagues that no longer match; refresh the season of the ones that stay.
	const toDelete: string[] = [];
	for (const row of existing) {
		if (row.league.status !== LeagueStatus.ACTIVE) continue;
		if (!wantedIds.has(row.leagueId)) {
			toDelete.push(row.id);
			affected.add(`${row.leagueId}:${row.season}`);
		} else if (row.season !== season) {
			await updateLeagueCompetition(row.id, { season });
			affected.add(`${row.leagueId}:${row.season}`);
			affected.add(`${row.leagueId}:${season}`);
		}
	}
	await deleteLeagueCompetitions(toDelete);

	await recalculateAll(affected);
}

/** Organizer notifications sent at the same time when a whole league is synced. */
const NOTIFICATION_BATCH_SIZE = 10;

/**
 * Seed or refresh one season of a league from the league side: link every competition of the
 * league's territory, drop links that no longer match, then recalculate the season once. Used on
 * league create and reactivate (current season) and by the admin backfill of a past season, which
 * is how a league created after New Year gets the standings of the year before. Existing opt-outs
 * and exclusions are kept.
 *
 * Organizers are notified last, so a slow email provider cannot leave the standings half done.
 * A past season notifies nobody: it is closed, so there is no opt-out left to offer.
 */
export async function syncLeagueCompetitions(leagueId: string, season: number = currentSeason()): Promise<RecalculationOutcome> {
	const league = await getLeague(leagueId);
	const territory = league && getTerritory(league.territoryCode);
	if (!league || !territory) return 'missing';
	if (league.status !== LeagueStatus.ACTIVE) return 'archived';

	const inTerritory = await findCompetitionsInTerritory(territory.postalPrefixes, season);
	const competitions = inTerritory.filter((c) => hasValidSpanishPostalCode(c.country, c.postalCode));
	const competitionIds = new Set(competitions.map((c) => c.id));
	const links = await getLeagueCompetitionLinks(leagueId);
	const linkedIds = new Set(links.map((link) => link.competitionId));

	const added = competitions.filter((c) => !linkedIds.has(c.id));
	await createLeagueCompetitions(
		leagueId,
		added.map((c) => c.id),
		season
	);

	const moved = links.filter((link) => competitionIds.has(link.competitionId) && link.season !== season);
	for (const link of moved) await updateLeagueCompetition(link.id, { season });
	const stale = links.filter((link) => link.season === season && !competitionIds.has(link.competitionId));
	await deleteLeagueCompetitions(stale.map((link) => link.id));

	const outcome = await recalculateSeason(leagueId, season, { allowLocked: true });
	await recalculateAll(new Set(moved.map((link): SeasonKey => `${leagueId}:${link.season}`)));

	if (!isSeasonLocked(season)) {
		for (let i = 0; i < added.length; i += NOTIFICATION_BATCH_SIZE) {
			const batch = added.slice(i, i + NOTIFICATION_BATCH_SIZE);
			await Promise.all(batch.map((c) => dispatchNotifications(notificationsForLeagueInclusion(c, league))));
		}
	}
	return outcome;
}

/** Preview for the admin form: competitions of the current season that a territory would include. */
export async function previewCompetitionsForTerritory(territoryCode: string, season: number = currentSeason()) {
	const territory = getTerritory(territoryCode);
	if (!territory) return [];
	return findCompetitionsInTerritory(territory.postalPrefixes, season);
}

async function requireMutableRow(leagueId: string, competitionId: number) {
	const row = await getLeagueCompetition(leagueId, competitionId);
	if (!row) throw new LeagueCompetitionNotFoundError();
	if (isSeasonLocked(row.season)) throw new SeasonLockedError(row.season);
	return row;
}

/** Organizer action: stop (or resume) counting the competition in one league. */
export async function setCompetitionOptOut(competitionId: number, leagueId: string, optOut: boolean) {
	const row = await requireMutableRow(leagueId, competitionId);
	if (row.status === LeagueCompetitionStatus.EXCLUDED) throw new CompetitionExcludedError();

	const status = optOut ? LeagueCompetitionStatus.OPTED_OUT : LeagueCompetitionStatus.INCLUDED;
	const updated = row.status === status ? row : await updateLeagueCompetition(row.id, { status });
	await recalculateSeason(leagueId, row.season);
	return updated;
}

/** Admin action: exclude the competition with a reason shown to the organizers. */
export async function excludeCompetition(leagueId: string, competitionId: number, reason: string) {
	const row = await requireMutableRow(leagueId, competitionId);
	const updated = await updateLeagueCompetition(row.id, { status: LeagueCompetitionStatus.EXCLUDED, reason });

	const [competition, league] = await Promise.all([getCompetitionForLeagueSync(competitionId), getLeague(leagueId)]);
	if (competition && league) await dispatchNotifications(notificationsForLeagueExclusion(competition, league, reason));

	await recalculateSeason(leagueId, row.season);
	return updated;
}

/** Admin action: undo an exclusion (or an opt-out) and count the competition again. */
export async function reincludeCompetition(leagueId: string, competitionId: number) {
	const row = await requireMutableRow(leagueId, competitionId);
	const updated = await updateLeagueCompetition(row.id, { status: LeagueCompetitionStatus.INCLUDED, reason: null });
	await recalculateSeason(leagueId, row.season);
	return updated;
}

/** Organizer / public view of the leagues a competition is linked to (active leagues only). */
export interface CompetitionLeagueView {
	leagueId: string;
	leagueName: string;
	territoryName: string;
	status: LeagueCompetitionStatus;
	reason: string | null;
	season: number;
	locked: boolean;
}

/**
 * Pass `includedOnly` for anyone who does not manage the competition: opt-outs, exclusions and the
 * admin's reason must not leave the server for them.
 */
export async function getCompetitionLeagues(
	competitionId: number,
	options: { includedOnly?: boolean } = {}
): Promise<CompetitionLeagueView[]> {
	const rows = await getLeagueCompetitionRowsForCompetition(competitionId);
	return rows
		.filter((row) => row.league.status === LeagueStatus.ACTIVE)
		.filter((row) => !options.includedOnly || row.status === LeagueCompetitionStatus.INCLUDED)
		.map((row) => ({
			leagueId: row.leagueId,
			leagueName: row.league.name,
			territoryName: getTerritory(row.league.territoryCode)?.name ?? row.league.territoryCode,
			status: row.status,
			reason: row.reason,
			season: row.season,
			locked: isSeasonLocked(row.season)
		}))
		.sort((a, b) => a.leagueName.localeCompare(b.leagueName));
}
