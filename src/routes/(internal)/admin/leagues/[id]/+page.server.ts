import type { PageServerLoad, Actions, RequestEvent } from './$types';
import { error, fail, redirect } from '@sveltejs/kit';
import { LeagueStatus, ScoringMethod } from '$prisma/enums';
import {
    createLeague,
    getLeague,
    getLeagueByTerritory,
    getLeagueCompetitions,
    getLeagueSeasons,
    getSeasonStandings,
    listLeagues,
    listSpanishCompetitionPostalCodes,
    updateLeague
} from '$lib/database/db_league';
import { getRoleAssignments } from '$lib/database/db_user';
import { SPAIN_CODE, TERRITORIES, getTerritory, territoriesForPostalCode } from '$lib/leagues/territories';
import { DEFAULT_SCORING_METHOD, SCORING_METHODS } from '$lib/leagues/scoring';
import { resolveImageUpload } from '$lib/services/image-upload.server';
import {
    LeagueCompetitionNotFoundError,
    excludeCompetition,
    reincludeCompetition,
    syncLeagueCompetitions
} from '$lib/services/league-inclusion';
import {
    SeasonLockedError,
    currentSeason,
    isSeasonLocked,
    recalculateSeason,
    type RecalculationOutcome
} from '$lib/services/league-standings';

const NEW_ID = 'new';
const LEAGUE_IMAGE_FOLDER = 'leagues';

export const load: PageServerLoad = async ({ params, url }) => {
    const season = currentSeason();
    const scoringMethods = SCORING_METHODS.map((method) => method.id);

    if (params.id === NEW_ID) {
        const [leagues, competitions] = await Promise.all([
            listLeagues({ includeArchived: true }),
            listSpanishCompetitionPostalCodes(season)
        ]);
        const taken = new Set(leagues.map((league) => league.territoryCode));
        const counts = new Map<string, number>();
        for (const { postalCode } of competitions) {
            for (const territory of territoriesForPostalCode(SPAIN_CODE, postalCode)) {
                counts.set(territory.code, (counts.get(territory.code) ?? 0) + 1);
            }
        }
        return {
            league: null,
            season,
            selectedSeason: season,
            seasons: [] as number[],
            scoringMethods,
            defaultScoringMethod: DEFAULT_SCORING_METHOD,
            territories: TERRITORIES.filter((territory) => !taken.has(territory.code)).map((territory) => ({
                code: territory.code,
                name: territory.name,
                level: territory.level,
                parent: territory.parent,
                competitionsCount: counts.get(territory.code) ?? 0
            })),
            competitions: [],
            standingsCount: 0
        };
    }

    const league = await getLeague(params.id);
    if (!league) throw error(404, { message: 'League not found', code: 'NOT_FOUND' });

    const seasonParam = Number(url.searchParams.get('season'));
    const selectedSeason = Number.isInteger(seasonParam) && seasonParam > 2000 ? seasonParam : season;

    const [seasonRows, competitions, standings] = await Promise.all([
        getLeagueSeasons(league.id),
        getLeagueCompetitions(league.id, selectedSeason),
        getSeasonStandings(league.id, selectedSeason)
    ]);
    // Last year is always offered so a league created after New Year can still be given its standings.
    const seasons = [...new Set([season, season - 1, ...seasonRows.map((row) => row.year)])].sort((a, b) => b - a);
    const calculatedAt = seasonRows.find((row) => row.year === selectedSeason)?.calculatedAt ?? null;
    const territory = getTerritory(league.territoryCode);

    return {
        league: {
            ...league,
            territoryName: territory?.name ?? league.territoryCode,
            territoryLevel: territory?.level ?? null
        },
        season,
        selectedSeason,
        seasons,
        calculatedAt,
        scoringMethods,
        defaultScoringMethod: league.scoringMethod,
        territories: [],
        competitions: competitions.map((row) => ({
            id: row.id,
            status: row.status,
            reason: row.reason,
            competition: row.competition
        })),
        standingsCount: standings.length
    };
};

async function requireAdmin(locals: RequestEvent['locals']) {
    if (!locals.user) return fail(401, { error: 'admin.leagues.errors.unauthorized' });
    // Explicit admin role check for mutation actions (same pattern as review_requests).
    const userRoles = await getRoleAssignments(locals.user.id);
    if (!userRoles?.some((role) => role.role === 'ADMIN')) {
        return fail(403, { error: 'admin.leagues.errors.forbidden' });
    }
    return null;
}

function outcomeError(outcome: RecalculationOutcome) {
    if (outcome === 'locked') return fail(409, { error: 'admin.leagues.errors.season_locked' });
    if (outcome === 'archived') return fail(409, { error: 'admin.leagues.errors.archived' });
    if (outcome === 'missing') return fail(404, { error: 'admin.leagues.errors.league_not_found' });
    return null;
}

function isScoringMethod(value: string | undefined): value is ScoringMethod {
    return !!value && SCORING_METHODS.some((method) => method.id === value);
}

function mutationError(err: unknown) {
    if (err instanceof SeasonLockedError) return fail(409, { error: 'admin.leagues.errors.season_locked' });
    if (err instanceof LeagueCompetitionNotFoundError) return fail(404, { error: 'admin.leagues.errors.not_found' });
    console.error('Admin league action failed:', err);
    return fail(500, { error: 'admin.leagues.errors.generic' });
}

export const actions: Actions = {
    save: async ({ locals, params, request }) => {
        const denied = await requireAdmin(locals);
        if (denied) return denied;

        const data = await request.formData();
        const name = data.get('name')?.toString().trim() ?? '';
        const description = data.get('description')?.toString().trim() || null;
        const scoringMethod = data.get('scoringMethod')?.toString();
        const image = data.get('image_cld_id')?.toString() || null;

        if (!name) return fail(400, { error: 'admin.leagues.errors.name_required' });
        if (!isScoringMethod(scoringMethod)) return fail(400, { error: 'admin.leagues.errors.scoring_method_invalid' });

        const upload = await resolveImageUpload(image, LEAGUE_IMAGE_FOLDER);
        if (upload.error) return fail(400, { error: 'admin.leagues.errors.image', detail: upload.error });

        let createdId: string | null = null;
        try {
            if (params.id === NEW_ID) {
                const territoryCode = data.get('territoryCode')?.toString() ?? '';
                if (!getTerritory(territoryCode)) return fail(400, { error: 'admin.leagues.errors.territory_invalid' });
                if (await getLeagueByTerritory(territoryCode)) return fail(400, { error: 'admin.leagues.errors.territory_taken' });

                const league = await createLeague({ name, description, image_cld_id: upload.publicId, territoryCode, scoringMethod });
                await syncLeagueCompetitions(league.id);
                createdId = league.id;
            } else {
                const existing = await getLeague(params.id);
                if (!existing) return fail(404, { error: 'admin.leagues.errors.league_not_found' });

                await updateLeague(params.id, { name, description, image_cld_id: upload.publicId, scoringMethod });
                if (existing.scoringMethod !== scoringMethod) await recalculateSeason(params.id, currentSeason());
            }
        } catch (err) {
            return mutationError(err);
        }

        if (createdId) throw redirect(303, `/admin/leagues/${createdId}?created=1`);
        return { success: 'admin.leagues.saved' };
    },

    archive: async ({ locals, params }) => {
        const denied = await requireAdmin(locals);
        if (denied) return denied;
        try {
            await updateLeague(params.id, { status: LeagueStatus.ARCHIVED });
            return { success: 'admin.leagues.archived' };
        } catch (err) {
            return mutationError(err);
        }
    },

    reactivate: async ({ locals, params }) => {
        const denied = await requireAdmin(locals);
        if (denied) return denied;
        try {
            await updateLeague(params.id, { status: LeagueStatus.ACTIVE });
            await syncLeagueCompetitions(params.id);
            return { success: 'admin.leagues.reactivated' };
        } catch (err) {
            return mutationError(err);
        }
    },

    recalculate: async ({ locals, params, request }) => {
        const denied = await requireAdmin(locals);
        if (denied) return denied;
        const data = await request.formData();
        const season = Number(data.get('season')) || currentSeason();
        try {
            const outcome = await recalculateSeason(params.id, season);
            return outcomeError(outcome) ?? { success: 'admin.leagues.recalculated' };
        } catch (err) {
            return mutationError(err);
        }
    },

    // Explicit admin override of the season lock: link the territory's competitions of a past year
    // and calculate its standings.
    backfill: async ({ locals, params, request }) => {
        const denied = await requireAdmin(locals);
        if (denied) return denied;
        const data = await request.formData();
        const season = Number(data.get('season'));
        if (!Number.isInteger(season) || season < 2000 || !isSeasonLocked(season)) {
            return fail(400, { error: 'admin.leagues.errors.season_not_past' });
        }
        try {
            const outcome = await syncLeagueCompetitions(params.id, season);
            return outcomeError(outcome) ?? { success: 'admin.leagues.backfilled' };
        } catch (err) {
            return mutationError(err);
        }
    },

    exclude: async ({ locals, params, request }) => {
        const denied = await requireAdmin(locals);
        if (denied) return denied;
        const data = await request.formData();
        const competitionId = Number(data.get('competitionId'));
        const reason = data.get('reason')?.toString().trim() ?? '';
        if (!Number.isInteger(competitionId)) return fail(400, { error: 'admin.leagues.errors.not_found' });
        if (!reason) return fail(400, { error: 'admin.leagues.errors.reason_required' });
        try {
            await excludeCompetition(params.id, competitionId, reason);
            return { success: 'admin.leagues.excluded' };
        } catch (err) {
            return mutationError(err);
        }
    },

    reinclude: async ({ locals, params, request }) => {
        const denied = await requireAdmin(locals);
        if (denied) return denied;
        const data = await request.formData();
        const competitionId = Number(data.get('competitionId'));
        if (!Number.isInteger(competitionId)) return fail(400, { error: 'admin.leagues.errors.not_found' });
        try {
            await reincludeCompetition(params.id, competitionId);
            return { success: 'admin.leagues.reincluded' };
        } catch (err) {
            return mutationError(err);
        }
    }
};
