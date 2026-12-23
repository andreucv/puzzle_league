<script lang="ts">
    import { page } from '$app/state';
    import { t } from '$lib/translations';
    import ArrowRightIcon from '@iconify-svelte/mdi/arrow-right';

    let { children } = $props();

    // The guides are siblings, not tabs: end-of-page cross-links point at the ones the reader
    // isn't currently on, and `ctaHref` is the primary action after reading a guide.
    const guides = [
        { key: 'participant', ctaHref: '/competitions/explore_competitions' },
        { key: 'organizer', ctaHref: '/request_permissions' },
        { key: 'leagues', ctaHref: '/leagues' }
    ];
    const current = $derived(guides.find((guide) => page.url.pathname.includes(`/how-it-works/${guide.key}`)) ?? guides[0]);
    const siblings = $derived(guides.filter((guide) => guide !== current));
</script>

<div class="container mx-auto px-4 py-10 max-w-2xl space-y-8 mb-8">
    {@render children()}

    <!-- End-of-guide primary CTA -->
    <a href={current.ctaHref} class="btn preset-filled-primary-500 rounded-4xl w-full justify-center gap-2">
        {$t(`how_it_works_guides.end_cta.${current.key}`)}
        <ArrowRightIcon width="1.2rem" height="1.2rem" class="shrink-0" />
    </a>

    <!-- Cross-links to the sibling guides -->
    <div class="space-y-3">
        {#each siblings as guide (guide.key)}
            <a
                href="/how-it-works/{guide.key}"
                class="card preset-tonal flex items-center justify-between gap-3 p-4 hover:preset-tonal-primary transition-colors"
            >
                <span class="text-sm">
                    <span class="text-surface-600-300">{$t(`how_it_works_guides.cross_link.to_${guide.key}_text`)}</span>
                    <span class="font-medium">{$t(`how_it_works_guides.cross_link.to_${guide.key}_link`)}</span>
                </span>
                <ArrowRightIcon width="1.2rem" height="1.2rem" class="text-primary-500 shrink-0" />
            </a>
        {/each}
    </div>
</div>
