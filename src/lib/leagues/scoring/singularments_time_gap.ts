import { ScoringMethod } from '$prisma/enums';
import {
	attended,
	participantKeyId,
	type AggregatedEntryPoints,
	type EntryPoints,
	type ParticipantAggregate,
	type ScorableEntry,
	type ScoringMethodImpl
} from './types';

/**
 * The SingularMents league rules (docs/features/leagues-system/requirements_from_first_organizer.md):
 * - 6 attendance points per attended entry, unlimited.
 * - The category winner (lowest finish time) gets 60 time points; everyone else who finished gets
 *   60 minus the whole minutes (rounded up) they finished after the winner, minimum 1.
 * - Did not finish: 0 time points. Nobody finished: no time points in that category.
 * - Only each participant's 12 best time results count; attendance always counts.
 */
export const ATTENDANCE_POINTS = 6;
export const WINNER_POINTS = 60;
export const MIN_FINISHER_POINTS = 1;
export const BEST_N = 12;

const MS_PER_MINUTE = 60_000;

export function timePointsForGap(gapMs: number): number {
	if (gapMs <= 0) return WINNER_POINTS;
	const gapMinutes = Math.ceil(gapMs / MS_PER_MINUTE);
	return Math.max(MIN_FINISHER_POINTS, WINNER_POINTS - gapMinutes);
}

function scoreCategory(entries: ScorableEntry[]): EntryPoints[] {
	const finishTimes = entries.filter((e) => e.finishTime !== null).map((e) => e.finishTime!.getTime());
	const winnerTime = finishTimes.length > 0 ? Math.min(...finishTimes) : null;

	const points: EntryPoints[] = [];
	for (const entry of entries) {
		if (!attended(entry)) continue;

		let timePoints = 0;
		let isWin = false;
		if (entry.finishTime !== null && winnerTime !== null) {
			const gap = entry.finishTime.getTime() - winnerTime;
			timePoints = timePointsForGap(gap);
			isWin = gap <= 0;
		}

		for (const participant of entry.participants) {
			points.push({
				entryId: entry.entryId,
				categoryId: entry.categoryId,
				competitionId: entry.competitionId,
				participant,
				attendancePoints: ATTENDANCE_POINTS,
				timePoints,
				isWin
			});
		}
	}
	return points;
}

function aggregate(points: EntryPoints[]): ParticipantAggregate[] {
	const groups = new Map<string, EntryPoints[]>();
	for (const p of points) {
		const id = participantKeyId(p.participant);
		groups.set(id, [...(groups.get(id) ?? []), p]);
	}

	const aggregates: ParticipantAggregate[] = [];
	for (const group of groups.values()) {
		// Best-N applies to time points only; stable sort keeps earlier results first on ties.
		const ordered = [...group].sort((a, b) => b.timePoints - a.timePoints);
		const results: AggregatedEntryPoints[] = ordered.map((r, index) => ({ ...r, counted: index < BEST_N }));

		const attendancePoints = results.reduce((sum, r) => sum + r.attendancePoints, 0);
		const timePoints = results.filter((r) => r.counted).reduce((sum, r) => sum + r.timePoints, 0);

		aggregates.push({
			participant: group[0].participant,
			totalPoints: attendancePoints + timePoints,
			attendancePoints,
			timePoints,
			competitionsCount: new Set(results.map((r) => r.competitionId)).size,
			wins: results.filter((r) => r.isWin).length,
			results
		});
	}
	return aggregates;
}

/** Total → counted time points → wins → attendances. 0 = shared position. */
function compare(a: ParticipantAggregate, b: ParticipantAggregate): number {
	return (
		b.totalPoints - a.totalPoints ||
		b.timePoints - a.timePoints ||
		b.wins - a.wins ||
		b.attendancePoints - a.attendancePoints
	);
}

export const singularmentsTimeGap: ScoringMethodImpl = {
	id: ScoringMethod.SINGULARMENTS_TIME_GAP,
	scoreCategory,
	aggregate,
	compare
};
