import { describe, it, expect, vi } from 'vitest';
import { prismaMock, mockFn } from '$tests/mocks/prisma';

vi.mock('$lib/database/create_prisma_client', () => ({ prisma: prismaMock, accelerateEnabled: false }));
vi.mock('$lib/notifications/dispatcher', () => ({ dispatchNotifications: vi.fn() }));
vi.mock('./league-standings', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./league-standings')>();
	return { ...actual, recalculateSeason: vi.fn().mockResolvedValue('done') };
});

import { dispatchNotifications } from '$lib/notifications/dispatcher';
import { recalculateSeason, SeasonLockedError } from './league-standings';
import {
	CompetitionExcludedError,
	LeagueCompetitionNotFoundError,
	excludeCompetition,
	getCompetitionLeagues,
	seasonOf,
	setCompetitionOptOut,
	syncCompetitionLeagues,
	syncLeagueCompetitions
} from './league-inclusion';

const mockCompetitionFindUnique = mockFn(prismaMock.competition.findUnique);
const mockCompetitionFindMany = mockFn(prismaMock.competition.findMany);
const mockLeagueFindMany = mockFn(prismaMock.league.findMany);
const mockLeagueFindUnique = mockFn(prismaMock.league.findUnique);
const mockLcFindMany = mockFn(prismaMock.leagueCompetition.findMany);
const mockLcFindUnique = mockFn(prismaMock.leagueCompetition.findUnique);
const mockLcCreate = mockFn(prismaMock.leagueCompetition.create);
const mockLcCreateMany = mockFn(prismaMock.leagueCompetition.createMany);
const mockLcUpdate = mockFn(prismaMock.leagueCompetition.update);
const mockLcDeleteMany = mockFn(prismaMock.leagueCompetition.deleteMany);

const YEAR = new Date().getFullYear();
const competition = {
	id: 10,
	name: 'Concurs de Sabadell',
	country: 'ES',
	postalCode: '08201',
	startDate: new Date(Date.UTC(YEAR, 2, 1)),
	status: 'NOT_STARTED',
	creatorId: 'org1',
	coorganizerAssignments: [{ userId: 'co1' }]
};
const catalunya = { id: 'L-CT', name: 'Lliga de Catalunya', territoryCode: 'ES-CT', status: 'ACTIVE' };
const barcelona = { id: 'L-B', name: 'Lliga de Barcelona', territoryCode: 'ES-B', status: 'ACTIVE' };

describe('seasonOf', () => {
	it('is the UTC year of the start date', () => {
		expect(seasonOf(new Date('2026-12-31T23:30:00Z'))).toBe(2026);
	});
});

describe('syncCompetitionLeagues', () => {
	it('creates INCLUDED rows for every matching active league and notifies the organizers', async () => {
		mockCompetitionFindUnique.mockResolvedValue(competition);
		mockLeagueFindMany.mockResolvedValue([catalunya, barcelona]);
		mockLcFindMany.mockResolvedValue([]);
		mockLcCreate.mockResolvedValue({});

		await syncCompetitionLeagues(10);

		expect(mockLeagueFindMany).toHaveBeenCalledWith({
			where: { status: 'ACTIVE', territoryCode: { in: ['ES-B', 'ES-CT', 'ES'] } }
		});
		expect(mockLcCreate).toHaveBeenCalledTimes(2);
		expect(mockLcCreate).toHaveBeenCalledWith({ data: { leagueId: 'L-CT', competitionId: 10, season: YEAR } });
		expect(dispatchNotifications).toHaveBeenCalledTimes(2);
		expect(vi.mocked(dispatchNotifications).mock.calls[0][0][0]).toMatchObject({
			userIds: ['org1', 'co1'],
			type: 'LEAGUE_COMPETITION_INCLUDED',
			link: '/competition/edit/10#official-leagues',
			data: { leagueName: 'Lliga de Catalunya', competitionName: 'Concurs de Sabadell' }
		});
		expect(recalculateSeason).toHaveBeenCalledWith('L-CT', YEAR);
		expect(recalculateSeason).toHaveBeenCalledWith('L-B', YEAR);
	});

	it('removes rows of active leagues that no longer match and keeps archived ones', async () => {
		mockCompetitionFindUnique.mockResolvedValue({ ...competition, postalCode: '50001' }); // moved to Zaragoza
		mockLeagueFindMany.mockResolvedValue([]);
		mockLcFindMany.mockResolvedValue([
			{ id: 'r1', leagueId: 'L-CT', season: YEAR, status: 'OPTED_OUT', league: catalunya },
			{ id: 'r2', leagueId: 'L-OLD', season: YEAR, status: 'INCLUDED', league: { ...catalunya, id: 'L-OLD', status: 'ARCHIVED' } }
		]);

		await syncCompetitionLeagues(10);

		expect(mockLcDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ['r1'] } } });
		expect(mockLcCreate).not.toHaveBeenCalled();
		expect(recalculateSeason).toHaveBeenCalledWith('L-CT', YEAR);
		expect(recalculateSeason).not.toHaveBeenCalledWith('L-OLD', YEAR);
	});

	it('treats a cancelled competition as matching nothing', async () => {
		mockCompetitionFindUnique.mockResolvedValue({ ...competition, status: 'CANCELLED' });
		mockLeagueFindMany.mockResolvedValue([]);
		mockLcFindMany.mockResolvedValue([{ id: 'r1', leagueId: 'L-CT', season: YEAR, status: 'INCLUDED', league: catalunya }]);

		await syncCompetitionLeagues(10);

		expect(mockLeagueFindMany).not.toHaveBeenCalled();
		expect(mockLcDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ['r1'] } } });
	});

	it('keeps the status of a row that still matches and refreshes its season when the date moved', async () => {
		mockCompetitionFindUnique.mockResolvedValue({ ...competition, startDate: new Date(Date.UTC(YEAR + 1, 0, 15)) });
		mockLeagueFindMany.mockResolvedValue([catalunya]);
		mockLcFindMany.mockResolvedValue([{ id: 'r1', leagueId: 'L-CT', season: YEAR, status: 'OPTED_OUT', league: catalunya }]);
		mockLcUpdate.mockResolvedValue({});

		await syncCompetitionLeagues(10);

		expect(mockLcUpdate).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { season: YEAR + 1 } });
		expect(mockLcCreate).not.toHaveBeenCalled();
		expect(dispatchNotifications).not.toHaveBeenCalled();
		expect(recalculateSeason).toHaveBeenCalledWith('L-CT', YEAR);
		expect(recalculateSeason).toHaveBeenCalledWith('L-CT', YEAR + 1);
	});

	it('does nothing when nothing changed', async () => {
		mockCompetitionFindUnique.mockResolvedValue(competition);
		mockLeagueFindMany.mockResolvedValue([catalunya]);
		mockLcFindMany.mockResolvedValue([{ id: 'r1', leagueId: 'L-CT', season: YEAR, status: 'INCLUDED', league: catalunya }]);

		await syncCompetitionLeagues(10);

		expect(mockLcCreate).not.toHaveBeenCalled();
		expect(mockLcUpdate).not.toHaveBeenCalled();
		expect(mockLcDeleteMany).not.toHaveBeenCalled();
		expect(recalculateSeason).not.toHaveBeenCalled();
	});
});

describe('syncLeagueCompetitions', () => {
	it('links the missing competitions of the current season, recalculates once, then notifies', async () => {
		mockLeagueFindUnique.mockResolvedValue(catalunya);
		mockCompetitionFindMany.mockResolvedValue([
			competition,
			{ ...competition, id: 11 },
			{ ...competition, id: 12 },
			{ ...competition, id: 13, postalCode: '08' } // malformed: matches the prefix query only
		]);
		mockLcFindMany.mockResolvedValue([
			{ id: 'r12', competitionId: 12, season: YEAR },
			{ id: 'gone', competitionId: 99, season: YEAR },
			{ id: 'other-year', competitionId: 98, season: YEAR - 1 }
		]);

		await syncLeagueCompetitions('L-CT');

		expect(mockCompetitionFindMany).toHaveBeenCalledWith(
			expect.objectContaining({ where: expect.objectContaining({ country: 'ES', OR: [{ postalCode: { startsWith: '08' } }, { postalCode: { startsWith: '17' } }, { postalCode: { startsWith: '25' } }, { postalCode: { startsWith: '43' } }] }) })
		);
		expect(mockLcCreateMany).toHaveBeenCalledWith({
			data: [
				{ leagueId: 'L-CT', competitionId: 10, season: YEAR },
				{ leagueId: 'L-CT', competitionId: 11, season: YEAR }
			],
			skipDuplicates: true
		});
		expect(mockLcDeleteMany).toHaveBeenCalledWith({ where: { id: { in: ['gone'] } } });
		expect(recalculateSeason).toHaveBeenCalledTimes(1);
		expect(recalculateSeason).toHaveBeenCalledWith('L-CT', YEAR, { allowLocked: true });
		expect(dispatchNotifications).toHaveBeenCalledTimes(2);
		expect(vi.mocked(recalculateSeason).mock.invocationCallOrder[0]).toBeLessThan(
			vi.mocked(dispatchNotifications).mock.invocationCallOrder[0]
		);
	});

	it('backfills a past season without notifying anyone', async () => {
		mockLeagueFindUnique.mockResolvedValue(catalunya);
		mockCompetitionFindMany.mockResolvedValue([{ ...competition, startDate: new Date(Date.UTC(YEAR - 1, 2, 1)) }]);
		mockLcFindMany.mockResolvedValue([]);

		expect(await syncLeagueCompetitions('L-CT', YEAR - 1)).toBe('done');

		expect(mockCompetitionFindMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: expect.objectContaining({
					startDate: { gte: new Date(Date.UTC(YEAR - 1, 0, 1)), lt: new Date(Date.UTC(YEAR, 0, 1)) }
				})
			})
		);
		expect(mockLcCreateMany).toHaveBeenCalledWith({
			data: [{ leagueId: 'L-CT', competitionId: 10, season: YEAR - 1 }],
			skipDuplicates: true
		});
		expect(recalculateSeason).toHaveBeenCalledWith('L-CT', YEAR - 1, { allowLocked: true });
		expect(dispatchNotifications).not.toHaveBeenCalled();
	});

	it('is a no-op for an archived league', async () => {
		mockLeagueFindUnique.mockResolvedValue({ ...catalunya, status: 'ARCHIVED' });
		expect(await syncLeagueCompetitions('L-CT')).toBe('archived');
		expect(mockCompetitionFindMany).not.toHaveBeenCalled();
	});
});

describe('setCompetitionOptOut', () => {
	it('flips INCLUDED to OPTED_OUT and recalculates', async () => {
		mockLcFindUnique.mockResolvedValue({ id: 'r1', leagueId: 'L-CT', competitionId: 10, season: YEAR, status: 'INCLUDED' });
		mockLcUpdate.mockResolvedValue({ id: 'r1', status: 'OPTED_OUT' });

		const row = await setCompetitionOptOut(10, 'L-CT', true);

		expect(mockLcUpdate).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'OPTED_OUT' } });
		expect(row.status).toBe('OPTED_OUT');
		expect(recalculateSeason).toHaveBeenCalledWith('L-CT', YEAR);
	});

	it('refuses a locked season, an excluded row and an unknown link', async () => {
		mockLcFindUnique.mockResolvedValueOnce({ id: 'r1', leagueId: 'L-CT', competitionId: 10, season: YEAR - 1, status: 'INCLUDED' });
		await expect(setCompetitionOptOut(10, 'L-CT', true)).rejects.toBeInstanceOf(SeasonLockedError);

		mockLcFindUnique.mockResolvedValueOnce({ id: 'r1', leagueId: 'L-CT', competitionId: 10, season: YEAR, status: 'EXCLUDED' });
		await expect(setCompetitionOptOut(10, 'L-CT', false)).rejects.toBeInstanceOf(CompetitionExcludedError);

		mockLcFindUnique.mockResolvedValueOnce(null);
		await expect(setCompetitionOptOut(10, 'L-CT', true)).rejects.toBeInstanceOf(LeagueCompetitionNotFoundError);

		expect(mockLcUpdate).not.toHaveBeenCalled();
	});
});

describe('excludeCompetition', () => {
	it('sets EXCLUDED with the reason, notifies the organizers and recalculates', async () => {
		mockLcFindUnique.mockResolvedValue({ id: 'r1', leagueId: 'L-CT', competitionId: 10, season: YEAR, status: 'INCLUDED' });
		mockLcUpdate.mockResolvedValue({ id: 'r1', status: 'EXCLUDED' });
		mockCompetitionFindUnique.mockResolvedValue(competition);
		mockLeagueFindUnique.mockResolvedValue(catalunya);

		await excludeCompetition('L-CT', 10, 'Unreliable results');

		expect(mockLcUpdate).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'EXCLUDED', reason: 'Unreliable results' } });
		expect(vi.mocked(dispatchNotifications).mock.calls[0][0][0]).toMatchObject({
			type: 'LEAGUE_COMPETITION_EXCLUDED',
			userIds: ['org1', 'co1'],
			data: expect.objectContaining({ reason: 'Unreliable results' })
		});
		expect(recalculateSeason).toHaveBeenCalledWith('L-CT', YEAR);
	});
});

describe('getCompetitionLeagues', () => {
	it('maps rows to the organizer view, drops archived leagues and flags locked seasons', async () => {
		const thisYear = new Date().getUTCFullYear();
		mockLcFindMany.mockResolvedValue([
			{
				leagueId: 'L1', competitionId: 7, season: thisYear, status: 'INCLUDED', reason: null,
				league: { id: 'L1', name: 'Catalunya', territoryCode: 'ES-CT', status: 'ACTIVE' }
			},
			{
				leagueId: 'L2', competitionId: 7, season: thisYear - 1, status: 'EXCLUDED', reason: 'Not a timed event',
				league: { id: 'L2', name: 'Barcelona', territoryCode: 'ES-B', status: 'ACTIVE' }
			},
			{
				leagueId: 'L3', competitionId: 7, season: thisYear, status: 'INCLUDED', reason: null,
				league: { id: 'L3', name: 'Old', territoryCode: 'ES', status: 'ARCHIVED' }
			}
		] as any);

		const view = await getCompetitionLeagues(7);

		expect(view.map((row) => row.leagueId)).toEqual(['L2', 'L1']);
		expect(view[0]).toMatchObject({ leagueName: 'Barcelona', territoryName: 'Barcelona', status: 'EXCLUDED', reason: 'Not a timed event', locked: true });
		expect(view[1]).toMatchObject({ leagueName: 'Catalunya', territoryName: 'Catalunya', status: 'INCLUDED', locked: false });

		const publicView = await getCompetitionLeagues(7, { includedOnly: true });
		expect(publicView.map((row) => row.leagueId)).toEqual(['L1']);
	});
});
