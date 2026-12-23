import { ScoringMethod } from '$prisma/enums';
import { singularmentsTimeGap } from './singularments_time_gap';
import type { ScorableEntry, ScoringMethodImpl, StandingRow } from './types';

export * from './types';

/** Registry of platform-provided scoring methods; the admin combobox is rendered from it. */
export const SCORING_METHODS: readonly ScoringMethodImpl[] = [singularmentsTimeGap];

export const DEFAULT_SCORING_METHOD = ScoringMethod.SINGULARMENTS_TIME_GAP;

export function getScoringMethod(id: ScoringMethod): ScoringMethodImpl {
	const method = SCORING_METHODS.find((m) => m.id === id);
	if (!method) throw new Error(`Unknown scoring method: ${id}`);
	return method;
}

/**
 * Score a whole season: every category's entries go through the method, results are aggregated
 * per participant, ordered, and given positions (shared on ties, next position skipped).
 */
export function computeStandings(method: ScoringMethodImpl, categories: ScorableEntry[][]): StandingRow[] {
	const points = categories.flatMap((entries) => method.scoreCategory(entries));
	const aggregates = method.aggregate(points).sort(method.compare);

	const rows: StandingRow[] = [];
	aggregates.forEach((aggregate, index) => {
		const previous = rows[index - 1];
		const position = previous && method.compare(previous, aggregate) === 0 ? previous.position : index + 1;
		rows.push({ ...aggregate, position });
	});
	return rows;
}
