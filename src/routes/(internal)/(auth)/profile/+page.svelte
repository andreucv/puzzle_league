<script lang="ts">
    import type { PageData } from "./$types";
    import { authClient } from "$lib/auth_client";
    import { goto } from "$app/navigation";
    import UserCard from "./components/UserCard.svelte";
    import LeaguesCard from "./components/LeaguesCard.svelte";
    import { getPosthog } from '$lib/analytics/posthog';

    import {t} from '$lib/translations';
    import GenericTitle from '$lib/components/common/titles/GenericTitle.svelte';

    let { data }: { data: PageData } = $props();

    // user and account come from page load (includes DB fields like country, postalCode)
    const user = $derived(data.user);
    const account = $derived(data.account);
    // Handle logout
    async function signOut() {
        await authClient.signOut({
            fetchOptions: {
                onSuccess: () => {
                    void getPosthog().then((posthog) => posthog.reset());
                    goto("/login");
                },
            },
        });
    }
</script>

<GenericTitle text={$t('profile.my_profile')} testId="profile-heading" />
<div class="container">
    <div class="space-y-6">
        <UserCard {user} {account}/>
        <LeaguesCard leagues={data.leagues} userId={user.id} />
        <div class="flex justify-start">
            <button
                id="sign-out"
                type="button"
                class="btn preset-filled-error-500"
                onclick={signOut}
                data-testid="sign-out-button"
            >
                Sign out
            </button>
        </div>
    </div>
</div>
