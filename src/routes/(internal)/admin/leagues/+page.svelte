<script lang="ts">
    import PlusIcon from '@iconify-svelte/mdi/plus';
    import TrophyOutlineIcon from '@iconify-svelte/mdi/trophy-outline';
    import { t, locale } from '$lib/translations';
    import GenericTitle from '$lib/components/common/titles/GenericTitle.svelte';

    let { data } = $props();

    const formatDateTime = (date: Date | string | null) => {
        if (!date) return $t('admin.leagues.never_calculated');
        const d = typeof date === 'string' ? new Date(date) : date;
        return d.toLocaleString($locale ?? undefined, { dateStyle: 'short', timeStyle: 'short' });
    };
</script>

<svelte:head>
    <title>{$t('admin.leagues.title')} - Puzzle League</title>
</svelte:head>

<GenericTitle text={$t('admin.leagues.title')} testId="admin-leagues-title" />
<div class="container mx-auto">
    <div class="mb-4 flex items-center justify-between">
        <span class="text-sm text-surface-500">{$t('admin.leagues.leagues_count', { count: data.leagues.length })}</span>
        <a href="/admin/leagues/new" class="btn preset-filled-primary-500 flex items-center gap-2" data-testid="admin-leagues-new">
            <PlusIcon width="1rem" height="1rem" />
            {$t('admin.leagues.new_league')}
        </a>
    </div>

    {#if data.leagues.length === 0}
        <div class="card p-8 text-center">
            <TrophyOutlineIcon class="text-6xl text-surface-400 mx-auto mb-4" />
            <p class="text-surface-500">{$t('admin.leagues.empty')}</p>
        </div>
    {:else}
        <div class="table-wrap card">
            <table class="table" data-testid="admin-leagues-table">
                <thead>
                    <tr>
                        <th>{$t('admin.leagues.col_name')}</th>
                        <th>{$t('admin.leagues.col_territory')}</th>
                        <th>{$t('admin.leagues.col_status')}</th>
                        <th class="text-right">{$t('admin.leagues.col_competitions', { year: data.season })}</th>
                        <th>{$t('admin.leagues.col_calculated')}</th>
                    </tr>
                </thead>
                <tbody>
                    {#each data.leagues as league (league.id)}
                        <tr>
                            <td>
                                <a href="/admin/leagues/{league.id}" class="font-semibold anchor">{league.name}</a>
                            </td>
                            <td>
                                <span>{league.territoryName}</span>
                                <span class="text-xs text-surface-500 ml-1">{league.territoryCode}</span>
                            </td>
                            <td>
                                <span class="badge text-xs {league.status === 'ACTIVE' ? 'preset-filled-success-500' : 'preset-filled-surface-400-600'}">
                                    {$t(`leagues.status.${league.status}`)}
                                </span>
                            </td>
                            <td class="text-right">{league.competitionsCount}</td>
                            <td class="text-sm text-surface-600">{formatDateTime(league.calculatedAt)}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    {/if}
</div>
