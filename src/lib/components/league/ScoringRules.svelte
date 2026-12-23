<script lang="ts">
    import type { ScoringMethod } from '$prisma/enums';
    import { t } from '$lib/translations';
    import {
        ATTENDANCE_POINTS,
        BEST_N,
        MIN_FINISHER_POINTS,
        WINNER_POINTS
    } from '$lib/leagues/scoring/singularments_time_gap';

    /** Plain-language rules of a scoring method; the numbers come from the scoring code itself. */
    let { method }: { method: ScoringMethod } = $props();

    const RULES: Record<ScoringMethod, { keys: string[]; values: Record<string, number> }> = {
        SINGULARMENTS_TIME_GAP: {
            keys: ['attendance', 'winner', 'gap', 'unfinished', 'best_n', 'teams', 'tiebreak'],
            values: { attendance: ATTENDANCE_POINTS, winner: WINNER_POINTS, min: MIN_FINISHER_POINTS, best: BEST_N }
        }
    };
    const rules = $derived(RULES[method]);
</script>

<ul class="list-disc pl-5 space-y-1.5 text-sm" data-testid="scoring-rules">
    {#each rules.keys as key (key)}
        <li>{$t(`leagues.scoring_rules.${method}.${key}`, rules.values)}</li>
    {/each}
</ul>
