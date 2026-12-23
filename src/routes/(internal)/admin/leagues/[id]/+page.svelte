<script lang="ts">
    import { onMount } from 'svelte';
    import { enhance } from '$app/forms';
    import type { SubmitFunction } from '@sveltejs/kit';
    import { goto } from '$app/navigation';
    import { page } from '$app/state';
    import { FileUpload } from '@skeletonlabs/skeleton-svelte';
    import ArrowLeftIcon from '@iconify-svelte/mdi/arrow-left';
    import DeleteIcon from '@iconify-svelte/mdi/delete';
    import RefreshIcon from '@iconify-svelte/mdi/refresh';
    import ArchiveOutlineIcon from '@iconify-svelte/mdi/archive-outline';
    import ArchiveArrowUpOutlineIcon from '@iconify-svelte/mdi/archive-arrow-up-outline';
    import { t, locale } from '$lib/translations';
    import GenericTitle from '$lib/components/common/titles/GenericTitle.svelte';
    import { cldUrl } from '$lib/utils/cld_url';
    import { showErrorToast, showSuccessToast } from '$lib/utils/toast';

    let { data } = $props();

    const isNew = $derived(data.league === null);

    // ── Form state (seeded once from the loaded league; later edits are local until saved) ──
    let territoryCode = $state('');
    // svelte-ignore state_referenced_locally
    let name = $state(data.league?.name ?? '');
    // svelte-ignore state_referenced_locally
    let description = $state(data.league?.description ?? '');
    // svelte-ignore state_referenced_locally
    let scoringMethod = $state<string>(data.league?.scoringMethod ?? data.defaultScoringMethod);
    // svelte-ignore state_referenced_locally
    let imageSrc = $state<string | undefined>(data.league?.image_cld_id ?? undefined);
    let imageError = $state<string | null>(null);
    let excludingId = $state<number | null>(null);
    let lastAutoName = '';

    const selectedTerritory = $derived(data.territories.find((territory) => territory.code === territoryCode) ?? null);

    // Default the league name to the official territory name while the admin has not typed one.
    $effect(() => {
        if (!selectedTerritory) return;
        if (name === '' || name === lastAutoName) {
            name = selectedTerritory.name;
            lastAutoName = selectedTerritory.name;
        }
    });

    // Territory options grouped as community → its provinces, state first.
    const territoryGroups = $derived.by(() => {
        const state = data.territories.filter((territory) => territory.level === 'state');
        const communities = data.territories.filter((territory) => territory.level === 'community');
        const groups = state.length ? [{ label: $t('leagues.territory_levels.state'), items: state }] : [];
        for (const community of communities) {
            groups.push({
                label: community.name,
                items: [community, ...data.territories.filter((territory) => territory.parent === community.code)]
            });
        }
        // Provinces whose community already has a league still need to be selectable.
        const orphanProvinces = data.territories.filter(
            (territory) => territory.level === 'province' && !communities.some((community) => community.code === territory.parent)
        );
        if (orphanProvinces.length) groups.push({ label: $t('leagues.territory_levels.province'), items: orphanProvinces });
        return groups;
    });

    // ── Image handling (same approach as the competition form) ──
    const MAX_IMAGE_FILE_SIZE = 10 * 1024 * 1024;
    const IMAGE_MAX_DIMENSION = 1200;
    const IMAGE_QUALITY = 0.8;

    function compressImage(file: File): Promise<string> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                let { width, height } = img;
                if (width > IMAGE_MAX_DIMENSION || height > IMAGE_MAX_DIMENSION) {
                    const scale = IMAGE_MAX_DIMENSION / Math.max(width, height);
                    width = Math.round(width * scale);
                    height = Math.round(height * scale);
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) { reject(new Error('Could not create canvas context')); return; }
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', IMAGE_QUALITY));
            };
            img.onerror = () => reject(new Error('Failed to load image'));
            img.src = URL.createObjectURL(file);
        });
    }

    async function handleImageChange(event: { acceptedFiles: File[] }) {
        imageError = null;
        const file = event.acceptedFiles[0];
        if (!file) return;
        if (file.size > MAX_IMAGE_FILE_SIZE) {
            imageError = $t('competition.form_error.image.too_large');
            return;
        }
        try {
            imageSrc = await compressImage(file);
        } catch {
            imageError = $t('competition.form_error.image.processing_failed');
        }
    }

    // ── Feedback ──
    const handleResult: SubmitFunction = () => {
        return async ({ result, update }) => {
            if (result.type === 'success' && result.data?.success) {
                showSuccessToast($t(result.data.success));
                excludingId = null;
            } else if (result.type === 'failure' && result.data?.error) {
                showErrorToast($t(result.data.error), result.data.detail ?? '');
            }
            await update({ reset: false });
        };
    };

    // Calculating a past season replaces its published standings, so ask first.
    const confirmBackfill: SubmitFunction = (input) => {
        if (!confirm($t('admin.leagues.backfill_confirm', { year: data.selectedSeason }))) {
            input.cancel();
            return;
        }
        return handleResult(input);
    };

    onMount(() => {
        if (page.url.searchParams.get('created')) {
            showSuccessToast($t('admin.leagues.created'));
            goto(page.url.pathname, { replaceState: true });
        }
    });

    function selectSeason(event: Event) {
        const season = (event.currentTarget as HTMLSelectElement).value;
        goto(`?season=${season}`, { replaceState: true, noScroll: true });
    }

    const formatDate = (date: Date | string) => {
        const d = typeof date === 'string' ? new Date(date) : date;
        return d.toLocaleDateString($locale ?? undefined);
    };
    const formatDateTime = (date: Date | string) => {
        const d = typeof date === 'string' ? new Date(date) : date;
        return d.toLocaleString($locale ?? undefined, { dateStyle: 'short', timeStyle: 'short' });
    };

    const competitionStatusClasses: Record<string, string> = {
        INCLUDED: 'preset-filled-success-500',
        OPTED_OUT: 'preset-filled-warning-500',
        EXCLUDED: 'preset-filled-error-500'
    };
    const seasonLocked = $derived(data.selectedSeason < data.season);
</script>

<svelte:head>
    <title>{isNew ? $t('admin.leagues.create_title') : data.league?.name} - Puzzle League</title>
</svelte:head>

<div class="container mx-auto space-y-6">
    <a href="/admin/leagues" class="anchor text-sm inline-flex items-center gap-1">
        <ArrowLeftIcon width="1rem" height="1rem" />
        {$t('admin.leagues.title')}
    </a>

    <div class="flex flex-wrap items-center justify-between gap-3">
        <GenericTitle text={isNew ? $t('admin.leagues.create_title') : data.league?.name} testId="admin-league-title" />
        {#if data.league}
            <div class="flex items-center gap-2">
                <span class="badge text-xs {data.league.status === 'ACTIVE' ? 'preset-filled-success-500' : 'preset-filled-surface-400-600'}">
                    {$t(`leagues.status.${data.league.status}`)}
                </span>
                {#if data.league.status === 'ACTIVE'}
                    <form method="POST" action="?/archive" use:enhance={handleResult}>
                        <button type="submit" class="btn btn-sm preset-tonal flex items-center gap-1" data-testid="admin-league-archive">
                            <ArchiveOutlineIcon width="1rem" height="1rem" />
                            {$t('admin.leagues.archive')}
                        </button>
                    </form>
                {:else}
                    <form method="POST" action="?/reactivate" use:enhance={handleResult}>
                        <button type="submit" class="btn btn-sm preset-filled-primary-500 flex items-center gap-1" data-testid="admin-league-reactivate">
                            <ArchiveArrowUpOutlineIcon width="1rem" height="1rem" />
                            {$t('admin.leagues.reactivate')}
                        </button>
                    </form>
                {/if}
            </div>
        {/if}
    </div>

    <!-- League form -->
    <form method="POST" action="?/save" use:enhance={handleResult} class="card p-6 space-y-4" data-testid="admin-league-form">
        {#if isNew}
            <label class="label">
                <span>{$t('admin.leagues.territory')}</span>
                <select name="territoryCode" class="select" bind:value={territoryCode} required data-testid="admin-league-territory">
                    <option value="" disabled>{$t('admin.leagues.territory_placeholder')}</option>
                    {#each territoryGroups as group (group.label)}
                        <optgroup label={group.label}>
                            {#each group.items as territory (territory.code)}
                                <option value={territory.code}>
                                    {territory.level === 'province' ? '— ' : ''}{territory.name} ({territory.code})
                                </option>
                            {/each}
                        </optgroup>
                    {/each}
                </select>
                <span class="text-xs text-surface-500">{$t('admin.leagues.territory_hint')}</span>
            </label>
            {#if selectedTerritory}
                <p class="text-sm" data-testid="admin-league-territory-preview">
                    {$t('admin.leagues.territory_preview', { count: selectedTerritory.competitionsCount, year: data.season })}
                </p>
            {/if}
        {:else if data.league}
            <p class="text-sm text-surface-600">
                {$t('admin.leagues.territory')}: <strong>{data.league.territoryName}</strong>
                <span class="text-xs text-surface-500">({data.league.territoryCode})</span>
            </p>
        {/if}

        <label class="label">
            <span>{$t('admin.leagues.name')}</span>
            <input name="name" class="input" bind:value={name} required maxlength="120" data-testid="admin-league-name" />
        </label>

        <label class="label">
            <span>{$t('admin.leagues.description')}</span>
            <textarea name="description" class="textarea" rows="3" bind:value={description} data-testid="admin-league-description"></textarea>
        </label>

        <label class="label">
            <span>{$t('admin.leagues.scoring_method')}</span>
            <select name="scoringMethod" class="select" bind:value={scoringMethod} data-testid="admin-league-scoring-method">
                {#each data.scoringMethods as method (method)}
                    <option value={method}>{$t(`leagues.scoring_methods.${method}`)}</option>
                {/each}
            </select>
            {#if !isNew}
                <span class="text-xs text-surface-500">{$t('admin.leagues.scoring_method_hint')}</span>
            {/if}
        </label>

        <div class="label">
            <span>{$t('admin.leagues.image')}</span>
            {#if imageSrc === undefined}
                <FileUpload accept="image/*" maxFiles={1} onFileChange={handleImageChange} onFileReject={() => (imageError = $t('competition.form_error.image.rejected'))}>
                    <FileUpload.Dropzone>
                        <FileUpload.Trigger class="btn preset-tonal">{$t('admin.leagues.choose_image')}</FileUpload.Trigger>
                    </FileUpload.Dropzone>
                    <FileUpload.HiddenInput />
                </FileUpload>
                {#if imageError}
                    <span class="text-error-500 text-sm mt-1">{imageError}</span>
                {/if}
            {:else}
                <div class="flex flex-col items-start gap-2">
                    <img
                        src={imageSrc.startsWith('data:') ? imageSrc : cldUrl(imageSrc, { width: 600, height: 300, crop: 'limit' })}
                        alt={name}
                        class="rounded-lg max-h-48"
                    />
                    <button type="button" class="btn btn-sm preset-filled-error-500 flex items-center gap-1" onclick={() => (imageSrc = undefined)}>
                        <DeleteIcon width="1rem" height="1rem" />
                        {$t('admin.leagues.remove_image')}
                    </button>
                </div>
            {/if}
            <input type="hidden" name="image_cld_id" value={imageSrc ?? ''} />
        </div>

        <div class="flex justify-end">
            <button type="submit" class="btn preset-filled-primary-500" data-testid="admin-league-save">
                {isNew ? $t('admin.leagues.create') : $t('admin.leagues.save')}
            </button>
        </div>
    </form>

    {#if data.league}
        <!-- Season -->
        <section class="card p-6 space-y-4" data-testid="admin-league-season">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <h3 class="text-lg font-semibold">{$t('admin.leagues.competitions_title', { year: data.selectedSeason })}</h3>
                <div class="flex items-center gap-2">
                    <label class="label flex items-center gap-2">
                        <span class="text-sm">{$t('admin.leagues.season')}</span>
                        <select class="select w-auto" value={String(data.selectedSeason)} onchange={selectSeason} data-testid="admin-league-season-select">
                            {#each data.seasons as season (season)}
                                <option value={String(season)}>{season}</option>
                            {/each}
                        </select>
                    </label>
                    {#if seasonLocked}
                        <form method="POST" action="?/backfill" use:enhance={confirmBackfill}>
                            <input type="hidden" name="season" value={data.selectedSeason} />
                            <button type="submit" class="btn btn-sm preset-tonal flex items-center gap-1" disabled={data.league.status !== 'ACTIVE'} data-testid="admin-league-backfill">
                                <RefreshIcon width="1rem" height="1rem" />
                                {$t('admin.leagues.backfill', { year: data.selectedSeason })}
                            </button>
                        </form>
                    {:else}
                        <form method="POST" action="?/recalculate" use:enhance={handleResult}>
                            <input type="hidden" name="season" value={data.selectedSeason} />
                            <button type="submit" class="btn btn-sm preset-tonal flex items-center gap-1" disabled={data.league.status !== 'ACTIVE'} data-testid="admin-league-recalculate">
                                <RefreshIcon width="1rem" height="1rem" />
                                {$t('admin.leagues.recalculate')}
                            </button>
                        </form>
                    {/if}
                </div>
            </div>

            <p class="text-sm text-surface-600">
                {$t('admin.leagues.participants_count', { count: data.standingsCount })}
                · {$t('admin.leagues.col_calculated')}: {data.calculatedAt ? formatDateTime(data.calculatedAt) : $t('admin.leagues.never_calculated')}
                {#if seasonLocked}
                    · <span class="text-warning-600">{$t('admin.leagues.season_locked_notice')}</span>
                {/if}
            </p>

            {#if data.competitions.length === 0}
                <p class="text-surface-500 text-sm">{$t('admin.leagues.no_competitions', { year: data.selectedSeason })}</p>
            {:else}
                <div class="table-wrap">
                    <table class="table" data-testid="admin-league-competitions">
                        <thead>
                            <tr>
                                <th>{$t('admin.leagues.col_competition')}</th>
                                <th>{$t('admin.leagues.col_date')}</th>
                                <th>{$t('admin.leagues.col_status')}</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {#each data.competitions as row (row.id)}
                                <tr>
                                    <td>
                                        <a href="/competitions/competition_details/{row.competition.id}" class="anchor font-semibold">{row.competition.name}</a>
                                        {#if row.competition.location}
                                            <div class="text-xs text-surface-500">{row.competition.location}</div>
                                        {/if}
                                    </td>
                                    <td class="text-sm">{formatDate(row.competition.startDate)}</td>
                                    <td>
                                        <span class="badge text-xs {competitionStatusClasses[row.status]}">
                                            {$t(`leagues.competition_status.${row.status}`)}
                                        </span>
                                        {#if row.status === 'EXCLUDED' && row.reason}
                                            <div class="text-xs text-surface-500 mt-1">{row.reason}</div>
                                        {/if}
                                    </td>
                                    <td class="text-right">
                                        {#if !seasonLocked}
                                            {#if row.status === 'EXCLUDED'}
                                                <form method="POST" action="?/reinclude" use:enhance={handleResult} class="inline">
                                                    <input type="hidden" name="competitionId" value={row.competition.id} />
                                                    <button type="submit" class="btn btn-sm preset-tonal">{$t('admin.leagues.reinclude')}</button>
                                                </form>
                                            {:else if excludingId === row.competition.id}
                                                <form method="POST" action="?/exclude" use:enhance={handleResult} class="flex items-center gap-2 justify-end">
                                                    <input type="hidden" name="competitionId" value={row.competition.id} />
                                                    <input name="reason" class="input input-sm max-w-xs" placeholder={$t('admin.leagues.exclude_reason')} required data-testid="admin-league-exclude-reason" />
                                                    <button type="submit" class="btn btn-sm preset-filled-error-500" data-testid="admin-league-exclude-confirm">{$t('admin.leagues.exclude')}</button>
                                                    <button type="button" class="btn btn-sm preset-tonal" onclick={() => (excludingId = null)}>{$t('admin.leagues.cancel')}</button>
                                                </form>
                                            {:else}
                                                <button type="button" class="btn btn-sm preset-tonal-error" onclick={() => (excludingId = row.competition.id)} data-testid="admin-league-exclude">
                                                    {$t('admin.leagues.exclude')}
                                                </button>
                                            {/if}
                                        {/if}
                                    </td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            {/if}
        </section>
    {/if}
</div>
