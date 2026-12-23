<script lang="ts">
    import { t, locale } from '$lib/translations';
    import { formatElapsedTime, getCategoryTypeName } from '$lib/utils/category_utils';
    import TitleBackButton from '$lib/components/common/buttons/TitleBackButton.svelte';
    import LeagueParticipantName from '$lib/components/league/LeagueParticipantName.svelte';

    let { data } = $props();

    type Result = (typeof data.results)[number];
    const hasDropped = $derived(data.results.some((result) => !result.counted));

    const formatDate = (date: Date) =>
        new Date(date).toLocaleDateString($locale ?? undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

    function resultLabel(result: Result): string {
        if (result.finishTime) return result.startTime ? formatElapsedTime(result.startTime, result.finishTime) : '-';
        return $t('leagues.breakdown.pieces', { count: result.nPiecesCompleted ?? 0 });
    }
</script>

<svelte:head>
    <title>{$t('leagues.breakdown.title')} - {data.league.name} {data.season}</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<div class="container mx-auto max-w-4xl space-y-6">
    <TitleBackButton
        href="/leagues/{data.league.id}?season={data.season}"
        text={$t('leagues.breakdown.title')}
        subtitle="{data.league.name} · {data.season}"
        testId="league-breakdown-title"
    />

    <section class="card p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="text-lg font-semibold"><LeagueParticipantName participant={data.participant} /></div>
            <span class="badge preset-tonal-primary">{$t('leagues.breakdown.position', { position: data.totals.position })}</span>
        </div>

        <div class="table-wrap">
            <table class="table" data-testid="league-breakdown">
                <thead>
                    <tr>
                        <th>{$t('leagues.breakdown.col_competition')}</th>
                        <th class="text-right">#</th>
                        <th class="text-right">{$t('leagues.breakdown.col_result')}</th>
                        <th class="text-right">{$t('leagues.page.col_attendance')}</th>
                        <th class="text-right">{$t('leagues.page.col_time')}</th>
                    </tr>
                </thead>
                <tbody>
                    {#each data.results as result (result.id)}
                        <tr data-testid="league-breakdown-row">
                            <td>
                                <a href="/competitions/competition_details/{result.competition.id}/results" class="anchor">{result.competition.name}</a>
                                <div class="text-xs text-surface-500">
                                    {formatDate(result.competition.startDate)} · {$t(getCategoryTypeName(result.category.type))}{result.category.subname
                                        ? ` · ${result.category.subname}`
                                        : ''}
                                </div>
                            </td>
                            <td class="text-right">{result.position}</td>
                            <td class="text-right">{resultLabel(result)}</td>
                            <td class="text-right">{result.attendancePoints}</td>
                            <td class="text-right">
                                <span class={result.counted ? '' : 'line-through text-surface-500'}>{result.timePoints}</span>
                                {#if !result.counted}
                                    <div class="text-xs text-surface-500">{$t('leagues.breakdown.dropped')}</div>
                                {/if}
                            </td>
                        </tr>
                    {/each}
                </tbody>
                <tfoot>
                    <tr class="font-semibold">
                        <td colspan="3">{$t('leagues.breakdown.total', { total: data.totals.totalPoints })}</td>
                        <td class="text-right">{data.totals.attendancePoints}</td>
                        <td class="text-right">{data.totals.timePoints}</td>
                    </tr>
                </tfoot>
            </table>
        </div>
        {#if hasDropped}
            <p class="text-xs text-surface-500">{$t('leagues.breakdown.dropped_hint')}</p>
        {/if}
    </section>
</div>
