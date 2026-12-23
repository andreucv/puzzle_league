<script lang="ts">
    import MedalOutlineIcon from '@iconify-svelte/mdi/medal-outline';
    import { t } from '$lib/translations';
    import { cldUrl } from '$lib/utils/cld_url';
    import GenericTitle from '$lib/components/common/titles/GenericTitle.svelte';
    import LeagueParticipantName from '$lib/components/league/LeagueParticipantName.svelte';
    import OfficialBadge from '$lib/components/league/OfficialBadge.svelte';

    let { data } = $props();

    type LeagueCard = (typeof data.leagues)[number];
    const active = $derived(data.leagues.filter((league) => !league.archived));
    const archived = $derived(data.leagues.filter((league) => league.archived));
</script>

<svelte:head>
    <title>{$t('leagues.list.title')} - PuzzLigas</title>
</svelte:head>

{#snippet card(league: LeagueCard)}
    <a href="/leagues/{league.id}" class="card overflow-hidden flex flex-col hover:preset-tonal-primary transition-colors" data-testid="league-card">
        {#if league.image}
            <img src={cldUrl(league.image, { width: 600, height: 240, crop: 'fill' })} alt="" class="w-full h-32 object-cover" loading="lazy" />
        {/if}
        <div class="p-4 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
                <h2 class="font-semibold">{league.name}</h2>
                <OfficialBadge />
            </div>
            <p class="text-sm text-surface-500">
                {league.territoryName} · {$t('leagues.list.competitions_count', { count: league.competitionsCount, season: data.season })}
            </p>
            <div class="text-sm flex flex-wrap items-center gap-2">
                <MedalOutlineIcon width="1rem" height="1rem" class="text-primary-500 shrink-0" />
                {#if league.leaders.length > 0}
                    <span class="text-surface-500">{$t('leagues.list.leader')}</span>
                    {#each league.leaders as leader, i (i)}
                        <LeagueParticipantName participant={leader} />
                    {/each}
                {:else}
                    <span class="text-surface-500">{$t('leagues.list.no_leader')}</span>
                {/if}
            </div>
        </div>
    </a>
{/snippet}

<div class="container mx-auto max-w-4xl space-y-6">
    <div>
        <GenericTitle text={$t('leagues.list.title')} testId="leagues-title" />
        <p class="text-sm text-surface-600-400">
            {$t('leagues.list.intro')}
            <a href="/how-it-works/leagues" class="anchor">{$t('leagues.official_card.learn_more')}</a>
        </p>
    </div>

    {#if active.length === 0}
        <div class="card p-8 text-center text-surface-500" data-testid="leagues-empty">
            <MedalOutlineIcon width="3rem" height="3rem" class="mx-auto mb-3 text-surface-400" />
            <p>{$t('leagues.list.empty')}</p>
        </div>
    {:else}
        <div class="grid gap-4 sm:grid-cols-2">
            {#each active as league (league.id)}
                {@render card(league)}
            {/each}
        </div>
    {/if}

    {#if archived.length > 0}
        <details data-testid="leagues-archived">
            <summary class="cursor-pointer text-sm font-medium text-surface-500">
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
