import { describe, it, expect, vi } from 'vitest';
import { prismaMock, mockFn, mockPrismaTransaction } from '$tests/mocks/prisma';

vi.mock('$lib/database/create_prisma_client', () => ({ prisma: prismaMock, accelerateEnabled: false }));

import {
	isSeasonLocked,
	recalculateSeason,
	recalculateLeaguesForCompetition,
	recalculateSeasonsForExternalParticipants,
	toScorableEntries
} from './league-standings';

const mockLeagueFindUnique = mockFn(prismaMock.league.findUnique);
const mockCategoryFindMany = mockFn(prismaMock.category.findMany);
const mockStandingCreateMany = mockFn(prismaMock.leagueStanding.createMany);
const mockEntryPointsCreateMany = mockFn(prismaMock.leagueEntryPoints.createMany);
const mockSeasonUpsert = mockFn(prismaMock.leagueSeason.upsert);
const mockLeagueCompetitionFindMany = mockFn(prismaMock.leagueCompetition.findMany);
const mockEntryPointsFindMany = mockFn(prismaMock.leagueEntryPoints.findMany);

const CURRENT_YEAR = new Date().getFullYear();
const activeLeague = { id: 'L1', status: 'ACTIVE', scoringMethod: 'SINGULARMENTS_TIME_GAP' };

function category(entries: unknown[], id = 1, competitionId = 10) {
	return { id, competitionId, entries };
}

describe('isSeasonLocked', () => {
	it('locks past years only', () => {
		const now = new Date('2026-03-01T00:00:00Z');
		expect(isSeasonLocked(2025, now)).toBe(true);
		expect(isSeasonLocked(2026, now)).toBe(false);
		expect(isSeasonLocked(2027, now)).toBe(false);
	});
});

describe('toScorableEntries', () => {
	it('attributes claimed external participants to the claiming user, once', () => {
		const scorable = toScorableEntries(
			category([
				{
					id: 'e1',
					finishTime: null,
					nPiecesCompleted: 100,
					users: [{ id: 'u1' }],
					externalParticipants: [
						{ id: 'x1', claimedById: 'u1' },
						{ id: 'x2', claimedById: null }
					]
				}
			]) as never
		);
		expect(scorable[0].participants).toEqual([{ userId: 'u1' }, { externalParticipantId: 'x2' }]);
		expect(scorable[0]).toMatchObject({ entryId: 'e1', categoryId: 1, competitionId: 10 });
	});
});

describe('recalculateSeason', () => {
	it('is a no-op for a locked season', async () => {
		expect(await recalculateSeason('L1', CURRENT_YEAR - 1)).toBe('locked');
		expect(mockLeagueFindUnique).not.toHaveBeenCalled();
	});

	it('calculates a locked season when explicitly allowed, keeping the method it was scored with', async () => {
		mockPrismaTransaction();
		mockLeagueFindUnique.mockResolvedValue({ ...activeLeague, scoringMethod: 'A_LATER_METHOD' });
		mockFn(prismaMock.leagueSeason.findUnique).mockResolvedValue({ scoringMethod: 'SINGULARMENTS_TIME_GAP' });
		mockCategoryFindMany.mockResolvedValue([]);

		expect(await recalculateSeason('L1', CURRENT_YEAR - 1, { allowLocked: true })).toBe('done');
		expect(mockSeasonUpsert).toHaveBeenCalledWith(
			expect.objectContaining({ update: expect.objectContaining({ scoringMethod: 'SINGULARMENTS_TIME_GAP' }) })
		);
	});

	it('is a no-op for an archived league', async () => {
		mockLeagueFindUnique.mockResolvedValue({ ...activeLeague, status: 'ARCHIVED' });
		expect(await recalculateSeason('L1', CURRENT_YEAR)).toBe('archived');
		expect(mockCategoryFindMany).not.toHaveBeenCalled();
	});

	it('replaces the season rows with freshly computed standings', async () => {
		mockPrismaTransaction();
		mockLeagueFindUnique.mockResolvedValue(activeLeague);
		mockCategoryFindMany.mockResolvedValue([
			category([
				{ id: 'e1', finishTime: new Date('2026-03-01T10:40:00Z'), nPiecesCompleted: null, users: [{ id: 'winner' }], externalParticipants: [] },
				{ id: 'e2', finishTime: new Date('2026-03-01T10:42:00Z'), nPiecesCompleted: null, users: [], externalParticipants: [{ id: 'x1', claimedById: null }] }
			])
		]);

		expect(await recalculateSeason('L1', CURRENT_YEAR)).toBe('done');

		expect(prismaMock.leagueEntryPoints.deleteMany).toHaveBeenCalledWith({ where: { leagueId: 'L1', season: CURRENT_YEAR } });
		expect(prismaMock.leagueStanding.deleteMany).toHaveBeenCalledWith({ where: { leagueId: 'L1', season: CURRENT_YEAR } });

		const standings = mockStandingCreateMany.mock.calls[0][0].data;
		expect(standings).toEqual([
			expect.objectContaining({ userId: 'winner', externalParticipantId: null, position: 1, totalPoints: 66, wins: 1 }),
			expect.objectContaining({ userId: null, externalParticipantId: 'x1', position: 2, totalPoints: 64, wins: 0 })
		]);
		const entryPoints = mockEntryPointsCreateMany.mock.calls[0][0].data;
		expect(entryPoints).toEqual([
			expect.objectContaining({ entryId: 'e1', userId: 'winner', timePoints: 60, attendancePoints: 6, counted: true }),
			expect.objectContaining({ entryId: 'e2', externalParticipantId: 'x1', timePoints: 58, attendancePoints: 6, counted: true })
		]);
		expect(mockSeasonUpsert).toHaveBeenCalledWith(
			expect.objectContaining({ where: { leagueId_year: { leagueId: 'L1', year: CURRENT_YEAR } } })
		);
	});

	it('writes an empty season when nothing is scorable', async () => {
		mockPrismaTransaction();
		mockLeagueFindUnique.mockResolvedValue(activeLeague);
		mockCategoryFindMany.mockResolvedValue([]);

		expect(await recalculateSeason('L1', CURRENT_YEAR)).toBe('done');
		expect(mockStandingCreateMany).not.toHaveBeenCalled();
		expect(mockSeasonUpsert).toHaveBeenCalled();
	});
});

describe('recalculateLeaguesForCompetition', () => {
	it('recalculates every linked league season and swallows failures', async () => {
		mockPrismaTransaction();
		mockLeagueCompetitionFindMany.mockResolvedValue([
			{ leagueId: 'L1', season: CURRENT_YEAR, status: 'INCLUDED' },
			{ leagueId: 'L2', season: CURRENT_YEAR, status: 'OPTED_OUT' }
		]);
		mockLeagueFindUnique.mockResolvedValueOnce(activeLeague).mockRejectedValueOnce(new Error('boom'));
		mockCategoryFindMany.mockResolvedValue([]);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		await expect(recalculateLeaguesForCompetition(10)).resolves.toBeUndefined();

		expect(mockLeagueFindUnique).toHaveBeenCalledTimes(2);
		expect(errorSpy).toHaveBeenCalled();
		errorSpy.mockRestore();
	});
});

describe('recalculateSeasonsForExternalParticipants', () => {
	it('recalculates the distinct seasons holding the claimed participants', async () => {
		mockPrismaTransaction();
		mockEntryPointsFindMany.mockResolvedValue([{ leagueId: 'L1', season: CURRENT_YEAR }]);
		mockLeagueFindUnique.mockResolvedValue(activeLeague);
		mockCategoryFindMany.mockResolvedValue([]);

		await recalculateSeasonsForExternalParticipants(['x1']);

		expect(mockEntryPointsFindMany).toHaveBeenCalledWith(
			expect.objectContaining({ where: { externalParticipantId: { in: ['x1'] } }, distinct: ['leagueId', 'season'] })
		);
		expect(mockLeagueFindUnique).toHaveBeenCalledWith({ where: { id: 'L1' } });
	});

	it('does nothing for an empty id list', async () => {
		await recalculateSeasonsForExternalParticipants([]);
		expect(mockEntryPointsFindMany).not.toHaveBeenCalled();
	});
});
