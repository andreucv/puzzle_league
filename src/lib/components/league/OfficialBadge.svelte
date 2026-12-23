<script lang="ts">
    import CheckDecagramIcon from '@iconify-svelte/mdi/check-decagram';
    import { t } from '$lib/translations';
</script>

<span class="badge preset-tonal-primary text-xs gap-1" data-testid="official-badge">
    <CheckDecagramIcon width="0.85rem" height="0.85rem" />
    {$t('leagues.official')}
</span>
