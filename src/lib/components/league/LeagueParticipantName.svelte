<script lang="ts">
    import { t } from '$lib/translations';
    import type { LeagueParticipantView } from '$lib/services/league-public';

    /** Participant label under the league identity rules (already applied on the server). */
    let { participant, href = null }: { participant: LeagueParticipantView; href?: string | null } = $props();

    const label = $derived(
        participant.name ??
            $t(participant.kind === 'external' ? 'leagues.external_participant' : 'results.anonymous_participant')
    );
    const nameClass = $derived(participant.name ? '' : 'italic text-surface-500');
</script>

<span class="inline-flex flex-wrap items-center gap-1.5 min-w-0">
    {#if participant.image}
        <img src={participant.image} alt="" class="w-5 h-5 shrink-0 rounded-full object-cover" loading="lazy" />
    {/if}
    {#if href}
        <a {href} class="break-words hover:text-primary-500 hover:underline {nameClass}">{label}</a>
    {:else}
        <span class="break-words {nameClass}">{label}</span>
    {/if}
    {#if participant.isViewer}
        <span class="badge preset-filled-primary-500 text-xs uppercase">{$t('leagues.you')}</span>
    {/if}
    {#if participant.hidden}
        <span class="badge preset-tonal-surface text-xs">{$t('leagues.hidden')}</span>
    {/if}
</span>
