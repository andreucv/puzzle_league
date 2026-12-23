import type { PageServerLoad } from "./$types";
import {
    getLeaguesOverview,
    toLeagueViewer,
} from "$lib/services/league-public";

export const load: PageServerLoad = async ({ parent }) => {
    const { user } = await parent();
    return getLeaguesOverview(toLeagueViewer(user));
};
