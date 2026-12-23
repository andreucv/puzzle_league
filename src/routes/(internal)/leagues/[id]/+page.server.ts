import type { PageServerLoad } from "./$types";
import { error } from "@sveltejs/kit";
import { getLeaguePage, toLeagueViewer } from "$lib/services/league-public";

export const load: PageServerLoad = async ({ params, url, parent }) => {
    const { user } = await parent();
    const seasonParam = url.searchParams.get("season");

    const leaguePage = await getLeaguePage(
        params.id,
        seasonParam ? Number(seasonParam) : null,
        toLeagueViewer(user),
    );
    if (!leaguePage)
        throw error(404, { message: "League not found", code: "NOT_FOUND" });
    return leaguePage;
};
