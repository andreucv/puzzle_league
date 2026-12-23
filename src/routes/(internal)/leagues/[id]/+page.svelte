<script lang="ts">
    import { goto } from '$app/navigation';
    import TargetAccountIcon from '@iconify-svelte/mdi/target-account';
    import { t, locale } from '$lib/translations';
    import { cldUrl } from '$lib/utils/cld_url';
    import TitleBackButton from '$lib/components/common/buttons/TitleBackButton.svelte';
    import LeagueParticipantName from '$lib/components/league/LeagueParticipantName.svelte';
    import OfficialBadge from '$lib/components/league/OfficialBadge.svelte';
    import ScoringRules from '$lib/components/league/ScoringRules.svelte';

    let { data } = $props();

    type Competition = (typeof data.upcoming)[number];
    const hasCompetitions = $derived(data.upcoming.length + data.past.length > 0);
    const viewerRow = $derived(data.standings.find((row) => row.participant.isViewer) ?? null);

    const formatDate = (date: Date) =>
        new Date(date).toLocaleDateString($locale ?? undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

    function selectSeason(event: Event) {
        goto(`?season=${(event.currentTarget as HTMLSelectElement).value}`, { replaceState: true, noScroll: true });
    }

    function goToMyPosition() {
        document.getElementById('my-position')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
</script>

<svelte:head>
    <title>{data.league.name} {data.season} - PuzzLigas</title>
</svelte:head>

{#snippet leagueLinks(label: string, leagues: { id: string; name: string }[])}
    {#if leagues.length > 0}
        <div class="flex flex-wrap items-center gap-2 text-sm">
            <span class="text-surface-500">{label}</span>
            {#each leagues as league (league.id)}
                <a href="/leagues/{league.id}" class="badge preset-tonal-surface text-xs">{league.name}</a>
            {/each}
        </div>
    {/if}
{/snippet}

{#snippet competitionList(title: string, competitions: Competition[])}
    {#if competitions.length > 0}
        <div>
            <h3 class="text-sm font-medium text-surface-500">{title} ({competitions.length})</h3>
            <ul class="divide-y divide-surface-200-800">
                {#each competitions as competition (competition.id)}
                    <li class="py-2 flex flex-wrap items-baseline gap-x-3 text-sm" data-testid="league-competition">
                        <span class="text-surface-500 w-16 shrink-0">{formatDate(competition.startDate)}</span>
                        <a href="/competitions/competition_details/{competition.id}" class="anchor">{competition.name}</a>
                        <span class="text-xs text-surface-500">
                            {competition.location} · {$t('leagues.page.categories_count', { count: competition.categoriesCount })}
                        </span>
                    </li>
                {/each}
            </ul>
        </div>
    {/if}
{/snippet}

<div class="container mx-auto max-w-4xl space-y-6">
    <TitleBackButton href="/leagues" text={data.league.name} subtitle={data.league.territoryName} testId="league-title">
        {#snippet trailing()}
            <OfficialBadge />
        {/snippet}
    </TitleBackButton>

    <section class="space-y-3">
        {#if data.league.image}
            <img src={cldUrl(data.league.image, { width: 1200, height: 400, crop: 'fill' })} alt="" class="w-full max-h-56 object-cover rounded-lg" />
        {/if}
        {#if data.league.archived}
            <p class="text-sm text-warning-600" data-testid="league-archived">{$t('leagues.page.archived_notice')}</p>
        {/if}
        {#if data.league.description}
            <p class="text-sm whitespace-pre-line">{data.league.description}</p>
        {/if}
        {@render leagueLinks($t('leagues.page.part_of'), data.partOf)}
        {@render leagueLinks($t('leagues.page.contains'), data.contains)}
    </section>

    <section class="card p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2">
                <h2 class="font-semibold">{$t('leagues.page.standings')}</h2>
                <select
                    class="select w-auto"
                    aria-label={$t('leagues.page.season')}
                    value={String(data.season)}
                    onchange={selectSeason}
                    data-testid="league-season-select"
                >
                    {#each data.seasons as season (season)}
                        <option value={String(season)}>{season}</option>
                    {/each}
                </select>
                {#if data.locked}
                    <span class="badge preset-tonal-success text-xs" data-testid="league-season-final">{$t('leagues.page.final')}</span>
                {/if}
            </div>
            {#if viewerRow}
                <button type="button" class="btn btn-sm preset-filled-primary-500 gap-1.5" onclick={goToMyPosition}>
                    <TargetAccountIcon width="1rem" height="1rem" />
                    {$t('leagues.page.go_to_my_position')}
                </button>
            {/if}
        </div>

        {#if data.standings.length === 0}
            <p class="text-sm text-surface-500 py-6 text-center" data-testid="league-standings-empty">
                {hasCompetitions
                    ? $t('leagues.page.no_standings')
                    : $t('leagues.page.no_competitions', { year: data.season })}
            </p>
        {:else}
            <div class="table-wrap">
                <table class="table" data-testid="league-standings">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>{$t('leagues.page.col_participant')}</th>
                            <th class="text-right">{$t('leagues.page.col_points')}</th>
                            <th class="text-right hidden sm:table-cell">{$t('leagues.page.col_time')}</th>
                            <th class="text-right hidden sm:table-cell">{$t('leagues.page.col_attendance')}</th>
                            <th class="text-right hidden sm:table-cell">{$t('leagues.page.col_competitions')}</th>
                            <th class="text-right hidden sm:table-cell">{$t('leagues.page.col_wins')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each data.standings as row (row.id)}
                            <tr
                                id={row.participant.isViewer ? 'my-position' : undefined}
                                class={row.participant.isViewer ? 'preset-tonal-primary' : ''}
                                data-testid="league-standing-row"
                            >
                                <td class="font-semibold">{row.position}</td>
                                <td>
                                    <LeagueParticipantName
                                        participant={row.participant}
                                        href={row.participant.id ? `/leagues/${data.league.id}/${data.season}/${row.participant.id}` : null}
                                    />
                                </td>
                                <td class="text-right font-semibold">{row.totalPoints}</td>
                                <td class="text-right hidden sm:table-cell">{row.timePoints}</td>
                                <td class="text-right hidden sm:table-cell">{row.attendancePoints}</td>
                                <td class="text-right hidden sm:table-cell">{row.competitionsCount}</td>
                                <td class="text-right hidden sm:table-cell">{row.wins}</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        {/if}
    </section>

    {#if hasCompetitions}
        <section class="card p-4 space-y-4">
            <h2 class="font-semibold">{$t('leagues.page.competitions', { year: data.season })}</h2>
            {@render competitionList($t('leagues.page.upcoming'), data.upcoming)}
            {@render competitionList($t('leagues.page.past'), data.past)}
        </section>
    {/if}

    <details class="card p-4">
        <summary class="cursor-pointer font-semibold">
            {$t('leagues.page.how_points_work')}
            <span class="text-sm font-normal text-surface-500">· {$t(`leagues.scoring_methods.${data.scoringMethod}`)}</span>
        </summary>
        <div class="pt-3 space-y-3">
            <ScoringRules method={data.scoringMethod} />
            <a href="/how-it-works/leagues" class="anchor text-sm">{$t('leagues.official_card.learn_more')}</a>
        </div>
    </details>

    {#if data.pastSeasons.length > 0}
        <section class="card p-4 space-y-2" data-testid="league-past-seasons">
            <h2 class="font-semibold">{$t('leagues.page.past_seasons')}</h2>
            <ul class="text-sm space-y-1.5">
                {#each data.pastSeasons as past (past.year)}
                    <li class="flex flex-wrap items-center gap-2">
                        <a href="?season={past.year}" class="anchor">{past.year}</a>
                        {#if past.champions.length > 0}
                            <span class="text-surface-500">{$t('leagues.page.champion')}</span>
                            {#each past.champions as champion, i (i)}
                                <LeagueParticipantName participant={champion} />
                            {/each}
                        {/if}
                    </li>
                {/each}
            </ul>
        </section>
    {/if}
</div>
