import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { listLeaguesWithSeasonSummary } from '$lib/database/db_league';
import { getTerritory } from '$lib/leagues/territories';
import { currentSeason } from '$lib/services/league-standings';

export const load: PageServerLoad = async () => {
    const season = currentSeason();
    try {
        const leagues = await listLeaguesWithSeasonSummary(season);
        return {
            season,
            leagues: leagues.map((league) => ({
                id: league.id,
                name: league.name,
                status: league.status,
                territoryCode: league.territoryCode,
                territoryName: getTerritory(league.territoryCode)?.name ?? league.territoryCode,
                competitionsCount: league._count.leagueCompetitions,
                calculatedAt: league.seasons[0]?.calculatedAt ?? null
            }))
        };
    } catch (err) {
        console.error('Error loading leagues:', err);
        throw error(500, { message: 'Unable to load leagues. Please try again later.', code: 'DB_ERROR' });
    }
};
