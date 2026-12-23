import type { PageServerLoad } from "./$types";
import { getCompetitionWithCategories, getCompetitionCategories} from "$lib/database/db_competition";
import { getCategoryEntriesFromCompetition, getWaitlistPositions } from "$lib/database/db_entry";
import { getCompetitionAccess } from "$lib/services/competition-access";
import { getPendingFollowedCategoryIds } from "$lib/services/category-follows";
import { isRegistrationScheduleAvailable } from "$lib/services/registration-open-scheduler";
import { getCompetitionLeagues } from "$lib/services/league-inclusion";


export const load: PageServerLoad = async ( event ) => {
    const competitionId = parseInt(event.params.id);

    // Use session from hooks (event.locals) instead of calling auth.api.getSession() again
    const user = event.locals.user;

    const recordsPromise = user
        ? getCategoryEntriesFromCompetition(competitionId, user.id)
        : Promise.resolve(undefined);

    const waitlistPositionsPromise = recordsPromise.then(async (entries) => {
        if (!entries) return {};
        const waitlistedIds = entries.filter(e => e.status === 'WAITLISTED').map(e => e.id);
        return getWaitlistPositions(competitionId, waitlistedIds);
    });

    const accessPromise = user
        ? getCompetitionAccess(competitionId, user.id)
        : Promise.resolve({ isCreator: false, isAdmin: false, isCoorganizer: false, isJudge: false, judgedCategoryIds: [], canManageCompetition: false });

    // Return all data as unwrapped promises for streaming — server responds instantly
    return {
        props:
        {
            competition_and_categories: getCompetitionWithCategories(competitionId),
            records: recordsPromise,
            waitlistPositions: waitlistPositionsPromise,
            categoriesWithCounts: getCompetitionCategories(competitionId),
            // Categories the viewer waits on to open ("notify me" bell); hidden without QStash.
            followedCategoryIds: user
                ? getPendingFollowedCategoryIds(competitionId, user.id)
                : Promise.resolve([] as number[]),
            followAvailable: isRegistrationScheduleAvailable(),
            // Official territorial leagues the competition is linked to ("Counts in" chips). Opt-outs
            // and exclusions are only sent to people who manage the competition.
            leagues: accessPromise.then((access) =>
                getCompetitionLeagues(competitionId, { includedOnly: !access.canManageCompetition })
            ),
            access: accessPromise,
        }
    }
}
