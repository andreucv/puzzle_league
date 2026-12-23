import { json, type RequestEvent } from '@sveltejs/kit';
import {
    CompetitionExcludedError,
    LeagueCompetitionNotFoundError,
    setCompetitionOptOut
} from '$lib/services/league-inclusion';
import { SeasonLockedError } from '$lib/services/league-standings';

/**
 * Organizer opt-out toggle for one official league. Authorization (creator, co-organizer or
 * admin) is enforced by the `competitionOrganizer` route guard in hooks.
 *
 * Body: `{ optOut: boolean }`. 409 when the season is locked, 403 when the row was excluded by an
 * admin (only an admin can re-include it), 404 when the competition is not in that league.
 */
export const POST = async (event: RequestEvent) => {
    const competitionId = parseInt(event.params.id as string);
    const leagueId = event.params.leagueId as string;
    if (isNaN(competitionId) || !leagueId) {
        return json({ error: 'Invalid competition or league ID' }, { status: 400 });
    }

    let optOut: unknown;
    try {
        ({ optOut } = await event.request.json());
    } catch {
        return json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    if (typeof optOut !== 'boolean') {
        return json({ error: 'optOut must be a boolean' }, { status: 400 });
    }

    try {
        const row = await setCompetitionOptOut(competitionId, leagueId, optOut);
        return json({ status: row.status });
    } catch (err) {
        if (err instanceof SeasonLockedError) {
            return json({ error: 'Season is closed', code: 'SEASON_LOCKED' }, { status: 409 });
        }
        if (err instanceof CompetitionExcludedError) {
            return json({ error: 'Competition was excluded by an admin', code: 'EXCLUDED' }, { status: 403 });
        }
        if (err instanceof LeagueCompetitionNotFoundError) {
            return json({ error: 'Competition is not in this league', code: 'NOT_FOUND' }, { status: 404 });
        }
        console.error('Error toggling league opt-out:', err);
        return json({ error: 'Failed to update league setting' }, { status: 500 });
    }
};
