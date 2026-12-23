<script lang="ts">
    import { t } from '$lib/translations';
    import Card from '$lib/components/common/card/Card.svelte';
    import ScoringRules from '$lib/components/league/ScoringRules.svelte';
    import { SCORING_METHODS } from '$lib/leagues/scoring';

    const sections = [
        { id: 'territorial-leagues', key: 'territorial' },
        { id: 'organizers', key: 'organizers' },
        { id: 'privacy', key: 'privacy' }
    ];
</script>

<svelte:head>
    <title>{$t('how_it_works_guides.leagues.page_title')}</title>
    <meta name="description" content={$t('how_it_works_guides.leagues.subtitle')} />
</svelte:head>

<!-- Hero -->
<div class="text-center space-y-3">
    <h1 class="h2 font-bold font-sans">{$t('how_it_works_guides.leagues.title')}</h1>
    <p class="text-lg text-surface-600-300">{$t('how_it_works_guides.leagues.subtitle')}</p>
</div>

{#each sections as section (section.id)}
    <section id={section.id} class="scroll-mt-20">
        <Card>
            <h2 class="font-semibold font-sans">{$t(`how_it_works_guides.leagues.${section.key}_title`)}</h2>
            <p class="text-sm text-surface-600-300 leading-relaxed">{$t(`how_it_works_guides.leagues.${section.key}_body`)}</p>
        </Card>
    </section>
{/each}

<section id="points" class="scroll-mt-20">
    <Card>
        <h2 class="font-semibold font-sans">{$t('leagues.page.how_points_work')}</h2>
        {#each SCORING_METHODS as method (method.id)}
            <h3 class="text-sm font-medium">{$t(`leagues.scoring_methods.${method.id}`)}</h3>
            <ScoringRules method={method.id} />
        {/each}
    </Card>
</section>
