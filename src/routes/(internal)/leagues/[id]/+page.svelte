<script lang="ts">
    import { goto } from '$app/navigation';
    import { Tabs } from '@skeletonlabs/skeleton-svelte';
    import ArrowRightIcon from '@iconify-svelte/mdi/arrow-right';
    import TargetAccountIcon from '@iconify-svelte/mdi/target-account';
    import { t, locale } from '$lib/translations';
    import { cldUrl } from '$lib/utils/cld_url';
    import { formatElapsedTime, getCategoryTypeName } from '$lib/utils/category_utils';
    import TitleBackButton from '$lib/components/common/buttons/TitleBackButton.svelte';
    import LeagueParticipantName from '$lib/components/league/LeagueParticipantName.svelte';
    import OfficialBadge from '$lib/components/league/OfficialBadge.svelte';

    let { data } = $props();

    type Competition = (typeof data.upcoming)[number];
    type Result = Competition['viewerResults'][number];
    const hasCompetitions = $derived(data.upcoming.length + data.past.length > 0);
    const viewerRow = $derived(data.standings.find((row) => row.participant.isViewer) ?? null);
    // Below this position the viewer's row is usually off screen, so a shortcut to it helps.
    const showGoToMyPosition = $derived((viewerRow?.position ?? 0) > 10);
    // Only worth a subtitle when the league name does not already say the territory.
    const subtitle = $derived(
        data.league.name.toLowerCase().includes(data.league.territoryName.toLowerCase()) ? undefined : data.league.territoryName
    );

    const formatDate = (date: Date) =>
        new Date(date).toLocaleDateString($locale ?? undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

    const resultPoints = (result: Result) => result.timePoints + result.attendancePoints;
    const competitionPoints = (competition: Competition) =>
        competition.viewerResults.reduce((sum, result) => sum + resultPoints(result), 0);

    /** "Position 3 · 34m 44s · 8 min behind the winner" */
    function resultLabel(result: Result): string {
        const parts = [$t('leagues.breakdown.place', { position: result.position })];
        if (!result.finishTime) {
            parts.push($t('leagues.breakdown.unfinished'), $t('leagues.breakdown.pieces', { count: result.nPiecesCompleted ?? 0 }));
        } else {
            if (result.startTime) parts.push(formatElapsedTime(result.startTime, result.finishTime));
            if (result.minutesBehindWinner) parts.push($t('leagues.breakdown.behind', { minutes: result.minutesBehindWinner }));
        }
        return parts.join(' · ');
    }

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
            <span class="text-surface-800-200">{label}</span>
            {#each leagues as league (league.id)}
                <a href="/leagues/{league.id}" class="badge preset-tonal-surface text-xs">{league.name}</a>
            {/each}
        </div>
    {/if}
{/snippet}

{#snippet competitionList(title: string, competitions: Competition[])}
    {#if competitions.length > 0}
        <div>
            <h3 class="text-sm font-medium text-surface-800-200">{title} ({competitions.length})</h3>
            <ul class="divide-y divide-surface-200-800">
                {#each competitions as competition (competition.id)}
                    <li class="py-3 grid grid-cols-[3.5rem_1fr_auto] gap-x-3 text-sm" data-testid="league-competition">
                        <span class="text-surface-800-200">{formatDate(competition.startDate)}</span>
                        <div class="min-w-0">
                            <a href="/competitions/competition_details/{competition.id}" class="underline font-medium text-surface-950-50">{competition.name}</a>
                            <p class="text-xs text-surface-800-200">
                                {competition.location ? `${competition.location} · ` : ''}{$t('leagues.page.categories_count', { count: competition.categoriesCount })}
                            </p>
                        </div>
                        {#if competition.viewerResults.length > 0}
                            <p class="text-right" data-testid="league-competition-points">
                                <span class="text-2xl font-bold leading-none">{competitionPoints(competition)}</span>
                                {$t('leagues.breakdown.points')}
                            </p>
                            <ul class="col-start-2 col-span-2 pt-2 space-y-2">
                                {#each competition.viewerResults as result (result.id)}
                                    <li class="border-l-2 border-primary-500 pl-3" data-testid="league-result">
                                        <p class="flex justify-between gap-3 font-semibold">
                                            <span>{$t(getCategoryTypeName(result.category.type))}{result.category.subname ? ` · ${result.category.subname}` : ''}</span>
                                            <span>{resultPoints(result)}</span>
                                        </p>
                                        <p>{resultLabel(result)}</p>
                                        <p class="text-surface-800-200">
                                            {result.timePoints > 0
                                                ? $t('leagues.breakdown.row_sum', { time: result.timePoints, attendance: result.attendancePoints })
                                                : $t('leagues.breakdown.row_attendance', { attendance: result.attendancePoints })}
                                        </p>
                                        {#if result.droppedTimePoints > 0}
                                            <p class="text-surface-800-200">{$t('leagues.breakdown.dropped', { time: result.droppedTimePoints })}</p>
                                        {/if}
                                    </li>
                                {/each}
                            </ul>
                        {:else if viewerRow && competition.past}
                            <p class="text-right text-surface-800-200">{$t('leagues.breakdown.no_points')}</p>
                        {/if}
                    </li>
                {/each}
            </ul>
        </div>
    {/if}
{/snippet}

<div class="container mx-auto max-w-4xl space-y-6">
    <TitleBackButton href="/leagues" text={data.league.name} {subtitle} testId="league-title" />

    <section class="space-y-3">
        <OfficialBadge />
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

    <section class="space-y-4">
        <div class="flex flex-wrap items-center gap-2">
            <h2 class="h5 font-sans font-semibold">{$t('leagues.page.season')}</h2>
            <select
                class="select w-auto font-semibold"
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
            <div data-testid="league-my-result">
                <p class="font-semibold">
                    {$t('leagues.page.my_result', { position: viewerRow.position, points: viewerRow.totalPoints })}
                </p>
                <p class="text-sm">
                    {$t('leagues.breakdown.sum', { time: viewerRow.timePoints, attendance: viewerRow.attendancePoints })}
                </p>
            </div>
        {/if}

        <Tabs defaultValue="standings">
            <Tabs.List>
                <Tabs.Trigger value="standings" class="flex-1" data-testid="league-tab-standings">{$t('leagues.page.standings')}</Tabs.Trigger>
                <Tabs.Trigger value="competitions" class="flex-1" data-testid="league-tab-competitions">
                    {$t('leagues.page.competitions')} ({data.upcoming.length + data.past.length})
                </Tabs.Trigger>
                <Tabs.Indicator />
            </Tabs.List>
            <Tabs.Content value="standings" class="space-y-3">
                {#if showGoToMyPosition}
                    <button type="button" class="btn btn-sm preset-tonal-primary gap-1.5" onclick={goToMyPosition}>
                        <TargetAccountIcon width="1rem" height="1rem" />
                        {$t('leagues.page.go_to_my_position')}
                    </button>
                {/if}
                {#if data.standings.length === 0}
                    <p class="text-sm text-surface-800-200 py-6 text-center" data-testid="league-standings-empty">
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
                                    <th class="text-right!">{$t('leagues.page.col_points')}</th>
                                    <th class="text-right! hidden sm:table-cell">{$t('leagues.page.col_time')}</th>
                                    <th class="text-right! hidden sm:table-cell">{$t('leagues.page.col_attendance')}</th>
                                    <th class="text-right! hidden sm:table-cell">{$t('leagues.page.col_competitions')}</th>
                                    <th class="text-right! hidden sm:table-cell">{$t('leagues.page.col_wins')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each data.standings as row (row.id)}
                                    <tr
                                        id={row.participant.isViewer ? 'my-position' : undefined}
                                        class={row.participant.isViewer ? 'bg-primary-200-800 text-surface-950-50 font-semibold' : ''}
                                        data-testid="league-standing-row"
                                    >
                                        <td class="font-semibold">{row.position}</td>
                                        <td>
                                            <LeagueParticipantName
                                                participant={row.participant}
                                                href={row.participant.id ? `/public_profile/${row.participant.id}` : null}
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
                <a href="/how-it-works/leagues#points" class="inline-block py-1 text-sm underline font-medium text-surface-950-50" data-testid="league-how-points-work">
                    {$t('leagues.page.how_points_work')}
                </a>
            </Tabs.Content>
            <Tabs.Content value="competitions" class="space-y-4">
                {#if hasCompetitions}
                    {@render competitionList($t('leagues.page.upcoming'), data.upcoming)}
                    {@render competitionList($t('leagues.page.past'), data.past)}
                {:else}
                    <p class="text-sm text-surface-800-200 py-6 text-center">{$t('leagues.page.no_competitions', { year: data.season })}</p>
                {/if}
            </Tabs.Content>
        </Tabs>
    </section>

    {#if data.pastSeasons.length > 0}
        <section class="border-t border-surface-200-800 pt-6" data-testid="league-past-seasons">
            <h2 class="h5 font-sans font-semibold">{$t('leagues.page.past_seasons')}</h2>
            <ul class="divide-y divide-surface-200-800">
                {#each data.pastSeasons as past (past.year)}
                    <li>
                        <a href="?season={past.year}" class="flex items-center gap-4 py-3 hover:preset-tonal-primary transition-colors">
                            <span class="text-lg font-bold">{past.year}</span>
                            <span class="flex-1 min-w-0 flex flex-wrap items-center gap-2 text-sm">
                                {#if past.champions.length > 0}
                                    {$t('leagues.page.champion')}:
                                    {#each past.champions as champion, i (i)}
                                        <LeagueParticipantName participant={champion} />
                                    {/each}
                                {/if}
                            </span>
                            <ArrowRightIcon width="1.2rem" height="1.2rem" class="shrink-0" />
                        </a>
                    </li>
                {/each}
            </ul>
        </section>
    {/if}
</div>
