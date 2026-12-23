import type { ScoringMethod } from '$prisma/enums';

/**
 * Who a result belongs to: a platform user (including claimed external participants) or an
 * unclaimed external participant. Exactly one id is set.
 */
export type ParticipantKey =
	| { userId: string; externalParticipantId?: undefined }
	| { externalParticipantId: string; userId?: undefined };

/** Stable string form of a ParticipantKey, for grouping. */
export function participantKeyId(key: ParticipantKey): string {
	return key.userId !== undefined ? `u:${key.userId}` : `x:${key.externalParticipantId}`;
}

/** One CONFIRMED entry of a COMPLETE category, as the scoring methods see it. */
export interface ScorableEntry {
	entryId: string;
	categoryId: number;
	competitionId: number;
	participants: ParticipantKey[];
	finishTime: Date | null;
	nPiecesCompleted: number | null;
}

/** Points earned by one participant for one entry. */
export interface EntryPoints {
	entryId: string;
	categoryId: number;
	competitionId: number;
	participant: ParticipantKey;
	attendancePoints: number;
	timePoints: number;
	isWin: boolean;
}

/** An EntryPoints row after the method's aggregation decided whether its time points count. */
export interface AggregatedEntryPoints extends EntryPoints {
	counted: boolean;
}

/** One participant's season totals, before positions are assigned. */
export interface ParticipantAggregate {
	participant: ParticipantKey;
	totalPoints: number;
	attendancePoints: number;
	timePoints: number;
	competitionsCount: number;
	wins: number;
	results: AggregatedEntryPoints[];
}

export interface StandingRow extends ParticipantAggregate {
	position: number;
}

export interface ScoringMethodImpl {
	id: ScoringMethod;
	/** Score one COMPLETE category. Entries of other categories must not be mixed in. */
	scoreCategory(entries: ScorableEntry[]): EntryPoints[];
	/** Group every scored result of the season per participant and apply best-N style rules. */
	aggregate(points: EntryPoints[]): ParticipantAggregate[];
	/** Ordering including the tiebreak; 0 means a shared position. */
	compare(a: ParticipantAggregate, b: ParticipantAggregate): number;
}

/** Attendance evidence: a finish time or a recorded piece count. Neither means no-show. */
export function attended(entry: Pick<ScorableEntry, 'finishTime' | 'nPiecesCompleted'>): boolean {
	return entry.finishTime !== null || entry.nPiecesCompleted !== null;
}
