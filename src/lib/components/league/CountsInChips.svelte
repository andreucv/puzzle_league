<script lang="ts">
    import MedalOutlineIcon from '@iconify-svelte/mdi/medal-outline';
    import { t } from '$lib/translations';
    import type { CompetitionLeagueView } from '$lib/services/league-inclusion';

    /**
     * "Counts in" chips on the competition details page. INCLUDED leagues are public;
     * OPTED_OUT / EXCLUDED rows are shown muted and only to people who manage the competition.
     */
    let { leagues = [], canManage = false }: { leagues: CompetitionLeagueView[]; canManage?: boolean } = $props();

    const visible = $derived(leagues.filter((row) => row.status === 'INCLUDED' || canManage));
</script>

{#if visible.length > 0}
    <div class="flex flex-wrap items-center gap-2" data-testid="counts-in-chips">
        <span class="text-sm text-surface-600-400 inline-flex items-center gap-1">
            <MedalOutlineIcon width="1rem" height="1rem" class="text-primary-500" />
            {$t('leagues.counts_in')}
        </span>
        {#each visible as row (row.leagueId)}
            <a
                href="/leagues/{row.leagueId}"
                class="badge text-xs {row.status === 'INCLUDED' ? 'preset-tonal-primary' : 'preset-tonal-surface opacity-70 line-through'}"
                title={row.status === 'INCLUDED' ? row.territoryName : $t(`leagues.competition_status.${row.status}`)}
                data-testid="counts-in-chip"
                data-status={row.status}
            >
                {row.leagueName}
            </a>
        {/each}
    </div>
{/if}
