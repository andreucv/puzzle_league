<script lang="ts">
    import MedalOutlineIcon from '@iconify-svelte/mdi/medal-outline';
    import LockOutlineIcon from '@iconify-svelte/mdi/lock-outline';
    import OpenInNewIcon from '@iconify-svelte/mdi/open-in-new';
    import { Switch } from '@skeletonlabs/skeleton-svelte';
    import { t } from '$lib/translations';
    import { showErrorToast, showSuccessToast } from '$lib/utils/toast';
    import type { CompetitionLeagueView } from '$lib/services/league-inclusion';

    /**
     * Organizer card on the competition edit page: which official territorial leagues the
     * competition counts in, with an opt-out switch per league. Mutations go through
     * POST /api/competitions/[id]/leagues/[leagueId] so the page form stays untouched.
     */
    let {
        competitionId = null,
        leagues = []
    }: { competitionId: number | null; leagues: CompetitionLeagueView[] } = $props();

    // Statuses changed through the API since the page loaded, layered over the loaded rows so a
    // later invalidation (e.g. after saving the form) still wins.
    let overrides = $state<Record<string, CompetitionLeagueView['status']>>({});
    let pending = $state<string | null>(null);
    const rows = $derived(leagues.map((row) => (overrides[row.leagueId] ? { ...row, status: overrides[row.leagueId] } : row)));

    async function toggle(row: CompetitionLeagueView, counting: boolean) {
        if (competitionId === null || pending) return;
        pending = row.leagueId;
        try {
            const res = await fetch(`/api/competitions/${competitionId}/leagues/${row.leagueId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ optOut: !counting })
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) {
                showErrorToast($t('leagues.official_card.update_failed'), body.error ?? '');
                return;
            }
            overrides = { ...overrides, [row.leagueId]: body.status };
            showSuccessToast($t(counting ? 'leagues.official_card.updated_in' : 'leagues.official_card.updated_out', { leagueName: row.leagueName }));
        } catch (err) {
            showErrorToast($t('leagues.official_card.update_failed'), err instanceof Error ? err.message : '');
        } finally {
            pending = null;
        }
    }
</script>

<section id="official-leagues" class="card preset-outlined-surface-200-800 p-4 rounded-lg space-y-3" data-testid="official-leagues-card">
    <h2 class="h4 font-semibold flex items-center gap-2">
        <MedalOutlineIcon width="1.5rem" height="1.5rem" class="text-primary-500" />
        {$t('leagues.official_card.title')}
    </h2>
    <p class="text-sm text-surface-600-400">{$t('leagues.official_card.intro')}</p>

    {#if competitionId === null}
        <p class="text-sm text-surface-500" data-testid="official-leagues-new-hint">{$t('leagues.official_card.new_competition_hint')}</p>
    {:else if rows.length === 0}
        <p class="text-sm text-surface-500" data-testid="official-leagues-none">{$t('leagues.official_card.none')}</p>
    {:else}
        <ul class="divide-y divide-surface-200-800">
            {#each rows as row (row.leagueId)}
                {@const counting = row.status === 'INCLUDED'}
                <li class="py-3 flex flex-wrap items-center justify-between gap-3" data-testid="official-league-row" data-league-id={row.leagueId} data-status={row.status}>
                    <div class="min-w-0">
                        <a href="/leagues/{row.leagueId}" class="font-semibold anchor">{row.leagueName}</a>
                        <span class="text-xs text-surface-500 ml-1">{row.territoryName} · {row.season}</span>
                        <div class="text-sm mt-0.5">
                            {#if row.status === 'EXCLUDED'}
                                <span class="text-error-500">{$t('leagues.official_card.excluded')}</span>
                                {#if row.reason}
                                    <span class="text-surface-600-400"> · {$t('leagues.official_card.excluded_reason', { reason: row.reason })}</span>
                                {/if}
                            {:else if counting}
                                <span class="text-success-600">{$t('leagues.official_card.counting')}</span>
                            {:else}
                                <span class="text-warning-600">{$t('leagues.official_card.opted_out')}</span>
                            {/if}
                            {#if row.locked}
                                <span class="inline-flex items-center gap-1 text-xs text-surface-500 ml-2">
                                    <LockOutlineIcon width="0.85rem" height="0.85rem" />
                                    {$t('leagues.official_card.locked', { season: row.season })}
                                </span>
                            {/if}
                        </div>
                    </div>
                    {#if row.status !== 'EXCLUDED'}
                        <Switch
                            checked={counting}
                            disabled={row.locked || pending === row.leagueId}
                            onCheckedChange={(e) => toggle(row, e.checked)}
                            data-testid="official-league-toggle"
                        >
                            <Switch.Control>
                                <Switch.Thumb />
                            </Switch.Control>
                            <Switch.Label class="text-sm">{$t('leagues.official_card.toggle_label')}</Switch.Label>
                            <Switch.HiddenInput />
                        </Switch>
                    {/if}
                </li>
            {/each}
        </ul>
    {/if}

    <a href="/how-it-works/leagues#territorial-leagues" class="anchor text-sm inline-flex items-center gap-1">
        {$t('leagues.official_card.learn_more')}
        <OpenInNewIcon width="0.9rem" height="0.9rem" />
    </a>
</section>
