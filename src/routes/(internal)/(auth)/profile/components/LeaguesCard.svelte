<script lang="ts">
    import { enhance } from '$app/forms';
    import { t } from '$lib/translations';
    import { showErrorToast } from '$lib/utils/toast';
    import type { getUserLeagues } from '$lib/database/db_league';

    /** Leagues where the user has points, each with a "hide me from the public standings" switch. */
    let { leagues }: { leagues: Awaited<ReturnType<typeof getUserLeagues>> } = $props();
</script>

{#if leagues.length > 0}
    <section class="card p-4 space-y-3" data-testid="profile-leagues">
        <h2 class="font-semibold">{$t('leagues.profile.title')}</h2>
        <p class="text-sm text-surface-800-200">{$t('leagues.profile.description')}</p>
        <ul class="divide-y divide-surface-200-800">
            {#each leagues as { league, hidden, seasons } (league.id)}
                <li class="py-3 flex flex-wrap items-center justify-between gap-3" data-testid="profile-league-row" data-hidden={hidden}>
                    <div class="min-w-0">
                        <a href="/leagues/{league.id}" class="font-semibold underline text-surface-950-50">{league.name}</a>
                        <div class="flex flex-wrap gap-x-3 text-sm">
                            {#each seasons as { season, position, totalPoints } (season)}
                                <a href="/leagues/{league.id}?season={season}" class="py-1 underline">
                                    {$t('leagues.profile.season_summary', { season, position, points: totalPoints })}
                                </a>
                            {/each}
                        </div>
                    </div>
                    <form
                        method="POST"
                        action="?/toggleLeagueVisibility"
                        use:enhance={() =>
                            async ({ result, update }) => {
                                if (result.type !== 'success') showErrorToast($t('leagues.profile.update_failed'), '');
                                await update({ reset: false });
                            }}
                    >
                        <input type="hidden" name="leagueId" value={league.id} />
                        <input type="hidden" name="hidden" value={String(!hidden)} />
                        <button type="submit" class="btn btn-sm preset-tonal" data-testid="profile-league-toggle">
                            {$t(hidden ? 'leagues.profile.show' : 'leagues.profile.hide')}
                        </button>
                    </form>
                </li>
            {/each}
        </ul>
    </section>
{/if}
