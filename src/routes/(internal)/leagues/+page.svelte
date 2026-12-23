<script lang="ts">
    import MedalOutlineIcon from '@iconify-svelte/mdi/medal-outline';
    import { t } from '$lib/translations';
    import { cldUrl } from '$lib/utils/cld_url';
    import GenericTitle from '$lib/components/common/titles/GenericTitle.svelte';
    import LeagueParticipantName from '$lib/components/league/LeagueParticipantName.svelte';

    let { data } = $props();

    type LeagueCard = (typeof data.leagues)[number];
    type MyLeague = NonNullable<typeof data.mine>['leagues'][number];

    const myLeagues = $derived(data.mine?.leagues ?? []);
    const myLeagueIds = $derived(new Set(myLeagues.map((league) => league.id)));
    const others = $derived(data.leagues.filter((league) => !league.archived && !myLeagueIds.has(league.id)));
    const archived = $derived(data.leagues.filter((league) => league.archived));
</script>

<svelte:head>
    <title>{$t('leagues.list.title')} - PuzzLigas</title>
</svelte:head>

{#snippet myCard(league: MyLeague, season: number, final: boolean)}
    <li class="card p-4 flex flex-col gap-3" data-testid="my-league-card">
        <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-lg font-semibold">{league.name}</h3>
            {#if league.hidden}
                <span class="badge preset-tonal-surface text-xs">{$t('leagues.hidden')}</span>
            {/if}
        </div>
        <div class="flex items-end justify-between gap-3">
            <p data-testid="my-league-position">
                <span class="block text-sm font-medium">{$t('leagues.list.position')}</span>
                <span class="text-4xl font-bold leading-none">{league.position}</span>
                <span class="font-medium">{$t('leagues.list.of_total', { total: league.participantsCount })}</span>
            </p>
            <p class="text-right" data-testid="my-league-points">
                <span class="text-xl font-semibold leading-none">{league.totalPoints}</span>
                {$t('leagues.list.points')}
            </p>
        </div>
        <dl class="border-t border-surface-300-700 pt-3 space-y-1">
            <div class="flex items-baseline justify-between gap-3">
                <dt>{$t('leagues.list.attended')}</dt>
                <dd class="font-bold">{league.competitionsCount}</dd>
            </div>
            {#if !final && league.pointsToNext}
                <div class="flex items-baseline justify-between gap-3">
                    <dt>{$t('leagues.list.to_next')}</dt>
                    <dd class="font-bold">{league.pointsToNext}</dd>
                </div>
            {/if}
        </dl>
        {#if !final && league.position === 1}
            <p class="font-medium">{$t('leagues.list.leading')}</p>
        {:else if !final && league.pointsToNext === 0}
            <p class="font-medium">{$t('leagues.list.tied_next')}</p>
        {/if}
        <a href="/leagues/{league.id}?season={season}" class="btn preset-filled-primary-500 mt-auto" data-testid="my-league-standings">
            {$t('leagues.list.see_standings')}
        </a>
    </li>
{/snippet}

{#snippet card(league: LeagueCard)}
    <a href="/leagues/{league.id}" class="card overflow-hidden flex flex-col hover:preset-tonal-primary transition-colors" data-testid="league-card">
        {#if league.image}
            <img src={cldUrl(league.image, { width: 600, height: 240, crop: 'fill' })} alt="" class="w-full h-32 object-cover" loading="lazy" />
        {/if}
        <div class="p-4 space-y-2">
            <h3 class="text-lg font-semibold">{league.name}</h3>
            <p class="text-sm text-surface-800-200">
                {$t('leagues.list.competitions_count', { count: league.competitionsCount, season: data.season })}
            </p>
            <div class="text-sm flex flex-wrap items-center gap-2">
                {#if league.leaders.length > 0}
                    <span class="text-surface-800-200">{$t('leagues.list.leader')}:</span>
                    {#each league.leaders as leader, i (i)}
                        <LeagueParticipantName participant={leader} />
                    {/each}
                {:else}
                    <span class="text-surface-800-200">{$t('leagues.list.no_leader')}</span>
                {/if}
            </div>
        </div>
    </a>
{/snippet}

<div class="container mx-auto max-w-4xl space-y-8">
    <div class="mb-4">
        <GenericTitle text={$t('leagues.list.title')} testId="leagues-title" />
        <p class="text-surface-800-200">
            {$t('leagues.list.intro')}
            <a href="/how-it-works/leagues" class="underline font-medium text-surface-950-50">{$t('leagues.official_card.learn_more')}</a>
        </p>
    </div>

    {#if data.mine}
        <section class="space-y-3" data-testid="my-leagues">
            <div>
                <h2 class="h5 font-sans font-semibold flex flex-wrap items-center gap-2">
                    {$t('leagues.list.mine', { season: data.mine.season })}
                    {#if data.mine.final}
                        <span class="badge preset-tonal-success text-xs">{$t('leagues.page.final')}</span>
                    {/if}
                </h2>
                {#if myLeagues.length > 1}
                    <p class="text-sm text-surface-800-200">{$t('leagues.list.mine_hint')}</p>
                {/if}
            </div>
            <ul class="grid gap-4 sm:grid-cols-2">
                {#each myLeagues as league (league.id)}
                    {@render myCard(league, data.mine.season, data.mine.final)}
                {/each}
            </ul>
        </section>
    {:else if data.user && others.length > 0}
        <section class="card p-4 space-y-3" data-testid="my-leagues-empty">
            <p>{$t('leagues.list.none_mine')}</p>
            <a href="/competitions/explore_competitions" class="btn preset-filled-primary-500">{$t('leagues.list.find_competition')}</a>
        </section>
    {/if}

    {#if others.length > 0}
        <section class="space-y-3">
            <h2 class="h5 font-sans font-semibold">{$t(data.mine ? 'leagues.list.others' : 'leagues.list.all')}</h2>
            <div class="grid gap-4 sm:grid-cols-2">
                {#each others as league (league.id)}
                    {@render card(league)}
                {/each}
            </div>
        </section>
    {:else if myLeagues.length === 0}
        <div class="card p-8 text-center text-surface-800-200" data-testid="leagues-empty">
            <MedalOutlineIcon width="3rem" height="3rem" class="mx-auto mb-3" />
            <p>{$t('leagues.list.empty')}</p>
        </div>
    {/if}

    {#if archived.length > 0}
        <details data-testid="leagues-archived">
            <summary class="cursor-pointer text-sm font-medium text-surface-800-200">
                {$t('leagues.list.archived', { count: archived.length })}
            </summary>
            <div class="grid gap-4 sm:grid-cols-2 mt-4">
                {#each archived as league (league.id)}
                    {@render card(league)}
                {/each}
            </div>
        </details>
    {/if}
</div>
