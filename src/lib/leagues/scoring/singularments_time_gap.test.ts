import { describe, it, expect } from 'vitest';
import { ScoringMethod } from '$prisma/enums';
import { computeStandings, getScoringMethod, participantKeyId, type ScorableEntry } from './index';
import { ATTENDANCE_POINTS, BEST_N, singularmentsTimeGap, timePointsForGap } from './singularments_time_gap';

const T0 = new Date('2026-03-01T10:00:00Z');
const at = (minutes: number, seconds = 0) => new Date(T0.getTime() + minutes * 60_000 + seconds * 1000);

let entryCounter = 0;
function entry(
	participantIds: string[],
	finishTime: Date | null,
	nPiecesCompleted: number | null = null,
	ctx: { categoryId?: number; competitionId?: number } = {}
): ScorableEntry {
	return {
		entryId: `e${++entryCounter}`,
		categoryId: ctx.categoryId ?? 1,
		competitionId: ctx.competitionId ?? 1,
		participants: participantIds.map((userId) => ({ userId })),
		finishTime,
		nPiecesCompleted
	};
}

function pointsOf(points: ReturnType<typeof singularmentsTimeGap.scoreCategory>, userId: string) {
	return points.find((p) => p.participant.userId === userId)!;
}

describe('timePointsForGap', () => {
	it('gives the winner 60 and rounds gaps up to the next minute', () => {
		expect(timePointsForGap(0)).toBe(60);
		expect(timePointsForGap(1)).toBe(59); // 1 ms → 1 minute
		expect(timePointsForGap(60_000)).toBe(59);
		expect(timePointsForGap(60_001)).toBe(58);
		expect(timePointsForGap(4.5 * 60_000)).toBe(55);
	});

	it('floors at 1 point for gaps of 59 minutes or more', () => {
		expect(timePointsForGap(59 * 60_000)).toBe(1);
		expect(timePointsForGap(90 * 60_000)).toBe(1);
	});
});

describe('scoreCategory', () => {
	it('scores winner, finishers, DNF and no-shows', () => {
		const points = singularmentsTimeGap.scoreCategory([
			entry(['winner'], at(40)),
			entry(['second'], at(42, 10)),
			entry(['dnf'], null, 350),
			entry(['noshow'], null, null)
		]);

		expect(pointsOf(points, 'winner')).toMatchObject({ attendancePoints: 6, timePoints: 60, isWin: true });
		expect(pointsOf(points, 'second')).toMatchObject({ attendancePoints: 6, timePoints: 57, isWin: false });
		expect(pointsOf(points, 'dnf')).toMatchObject({ attendancePoints: 6, timePoints: 0, isWin: false });
		expect(points.find((p) => p.participant.userId === 'noshow')).toBeUndefined();
	});

	it('shares the win on identical finish times', () => {
		const points = singularmentsTimeGap.scoreCategory([entry(['a'], at(30)), entry(['b'], at(30))]);
		expect(pointsOf(points, 'a')).toMatchObject({ timePoints: 60, isWin: true });
		expect(pointsOf(points, 'b')).toMatchObject({ timePoints: 60, isWin: true });
	});

	it('gives attendance only when nobody finished', () => {
		const points = singularmentsTimeGap.scoreCategory([entry(['a'], null, 200), entry(['b'], null, 100)]);
		expect(points.every((p) => p.timePoints === 0 && p.attendancePoints === ATTENDANCE_POINTS)).toBe(true);
		expect(points.every((p) => !p.isWin)).toBe(true);
	});

	it('gives every member of a pair the full entry points', () => {
		const points = singularmentsTimeGap.scoreCategory([entry(['p1', 'p2'], at(20)), entry(['solo'], at(25))]);
		expect(pointsOf(points, 'p1')).toMatchObject({ timePoints: 60, isWin: true });
		expect(pointsOf(points, 'p2')).toMatchObject({ timePoints: 60, isWin: true });
		expect(pointsOf(points, 'solo').timePoints).toBe(55);
	});

	it('keeps external participants distinct from users', () => {
		const points = singularmentsTimeGap.scoreCategory([
			{ ...entry([], at(20)), participants: [{ externalParticipantId: 'ext1' }] }
		]);
		expect(participantKeyId(points[0].participant)).toBe('x:ext1');
	});
});

describe('aggregate', () => {
	it('counts only the best 12 time results but every attendance', () => {
		const categories: ScorableEntry[][] = [];
		for (let i = 0; i < BEST_N + 3; i++) {
			// Participant "u" finishes i minutes after a fixed winner → time points 60 - i (i=0 wins).
			categories.push([
				entry(['w'], at(0), null, { categoryId: i, competitionId: i }),
				entry(['u'], at(i), null, { categoryId: i, competitionId: i })
			]);
		}
		const rows = computeStandings(singularmentsTimeGap, categories);
		const u = rows.find((r) => r.participant.userId === 'u')!;

		expect(u.attendancePoints).toBe((BEST_N + 3) * ATTENDANCE_POINTS);
		// Counted time results: 60, 59, ..., 49 (12 results); dropped: 48, 47, 46.
		const expectedTime = Array.from({ length: BEST_N }, (_, i) => 60 - i).reduce((a, b) => a + b, 0);
		expect(u.timePoints).toBe(expectedTime);
		expect(u.totalPoints).toBe(u.attendancePoints + expectedTime);
		expect(u.results.filter((r) => !r.counted).map((r) => r.timePoints)).toEqual([48, 47, 46]);
		expect(u.competitionsCount).toBe(BEST_N + 3);
		expect(u.wins).toBe(1);
	});

	it('treats two categories of one competition as two results but one competition', () => {
		const rows = computeStandings(singularmentsTimeGap, [
			[entry(['u'], at(10), null, { categoryId: 1, competitionId: 7 })],
			[entry(['u'], at(10), null, { categoryId: 2, competitionId: 7 })]
		]);
		const u = rows[0];
		expect(u.results).toHaveLength(2);
		expect(u.competitionsCount).toBe(1);
		expect(u.totalPoints).toBe(2 * (60 + ATTENDANCE_POINTS));
	});
});

describe('computeStandings ordering and positions', () => {
	it('orders by total, then counted time points, then wins, then attendances', () => {
		// a: 1 win (66). b: finished 1 min behind in two categories (2 × 65 = 130) → b first on total.
		// c and d: same total, c has more time points (less attendance).
		const rows = computeStandings(singularmentsTimeGap, [
			[entry(['a'], at(0)), entry(['b'], at(1)), entry(['c'], at(2))],
			[entry(['b'], at(1)), entry(['z'], at(0)), entry(['d'], null, 10)]
		]);
		const order = rows.map((r) => r.participant.userId);
		expect(order.indexOf('b')).toBeLessThan(order.indexOf('a'));
		expect(order.indexOf('a')).toBeLessThan(order.indexOf('c'));
		expect(order.indexOf('c')).toBeLessThan(order.indexOf('d'));
	});

	it('shares positions on full ties and skips the next position', () => {
		const rows = computeStandings(singularmentsTimeGap, [
			[entry(['a'], at(0)), entry(['b'], at(0)), entry(['c'], at(5))]
		]);
		expect(rows.map((r) => [r.participant.userId, r.position])).toEqual([
			['a', 1],
			['b', 1],
			['c', 3]
		]);
	});

	it('is resolvable from the registry', () => {
		expect(getScoringMethod(ScoringMethod.SINGULARMENTS_TIME_GAP)).toBe(singularmentsTimeGap);
	});
});
