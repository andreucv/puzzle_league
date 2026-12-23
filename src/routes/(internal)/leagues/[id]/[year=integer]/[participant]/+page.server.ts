import type { PageServerLoad } from "./$types";
import { error } from "@sveltejs/kit";
import {
    getLeagueParticipantPage,
    toLeagueViewer,
} from "$lib/services/league-public";

export const load: PageServerLoad = async ({ params, parent }) => {
    const { user } = await parent();
    const breakdown = await getLeagueParticipantPage(
        params.id,
        Number(params.year),
        params.participant,
        toLeagueViewer(user),
    );
    if (!breakdown)
        throw error(404, {
            message: "Participant not found in this league",
            code: "NOT_FOUND",
        });
    return breakdown;
};
