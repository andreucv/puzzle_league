import { error, fail, redirect } from '@sveltejs/kit';
import type { Action, Actions, PageServerLoad } from './$types';
import { updateCompetition, getCompetitionWithCategories } from '$lib/database/db_competition';
import { hasOpenRegistration } from '$lib/utils/registration_utils';
import { PARTICIPANT_TAG_TYPES } from '$lib/database/db_participant_tags';
import { CategoryType, CompetitionStatus } from '$prisma/enums';
import type { Prisma } from '$prisma/client';
import { getPostHogClient } from '$lib/server/posthog';
import { getCompetitionAccess } from '$lib/services/competition-access';
import { scheduleTableReminder } from '$lib/services/table-reminder-scheduler';
import { prisma } from '$lib/database/create_prisma_client';
import { env } from '$env/dynamic/private';

// Capacity unit rate (euros per slot) for the enablement-price priming (P1).
// Placeholder default until the rate is fixed — see 04-plan.md open question 1.
const UNIT_RATE_EUR = Number(env.COMPETITION_UNIT_RATE_EUR ?? '0.3');

import { superValidate, message} from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

import {
    CompetitionEditSchema,
    type CompetitionEditData,
    transformPuzzleIds,
    transformTagCategories,
    autoComputeDateBounds,
} from '../services/competition-form';
import { resolveImageUpload } from '../services/image-upload.server';
import { getCompetitionLeagues, syncCompetitionLeagues } from '$lib/services/league-inclusion';

// Vercel serverless function config — allow enough time for image uploads
export const config = {
    maxDuration: 60
};

export const load: PageServerLoad = async (event) => {

    let competitionId = null;
    if (event.params.id) {
        competitionId = parseInt(event.params.id);
    }

    try {
        const user = event.locals.user;
        if (!user) {
            throw error(401, { message: 'You need to be signed in to edit competitions.', code: 'AUTH_REQUIRED' });
        }

        let competition = null;
        let competitionData = null;
        if (competitionId) {
            competition = await getCompetitionWithCategories(competitionId);

            if (!competition || isNaN(competitionId) || competitionId === undefined) {
                throw error(404, { message: `Competition not found.`, code: 'NOT_FOUND' });
            }

            if (competition.status !== CompetitionStatus.NOT_STARTED) {
                const categoryTypes = Object.values(CategoryType);
                const form = await superValidate(null, zod4(CompetitionEditSchema));
                // Organizers can still opt out of official leagues after the competition is locked for
                // edits (the league notification links here), so load the card for them only.
                const lockedAccess = await getCompetitionAccess(competitionId, user.id);
                const officialLeagues = lockedAccess.canManageCompetition ? await getCompetitionLeagues(competitionId) : [];
                return {
                    form,
                    props: { categoryTypes },
                    officialLeagues,
                    notEditable: {
                        competitionId,
                        competitionName: competition.name,
                        status: competition.status
                    }
                };
            }

            // Check if the user has organizer access (creator, admin, or scoped organizer)
            const access = await getCompetitionAccess(competitionId, user.id);
            if (!access.canManageCompetition) {
                console.error("competition/edit/+page.server.ts creatorId:", competition.creatorId, "!= user.id:", user.id);
                throw error(403, { message: 'You are not authorized to edit this competition.', code: 'FORBIDDEN' });
            }

            // Convert Date objects to ISO strings for the form
            competitionData = {
                ...competition,
                registrationOpen: hasOpenRegistration(competition.categories),
                startDate: competition.startDate.toISOString(),
                endDate: competition.endDate.toISOString(),
                categories: competition.categories.map(cat => ({
                    ...cat,
                    startTime: cat.startTime.toISOString(),
                    endTime: cat.endTime.toISOString(),
                    puzzleIds: (cat as any).puzzles?.map((p: any) => p.id) || [],
                    tagCategories: (cat as any).tagCategories?.map((tc: any) => ({
                        tag: tc.tag,
                        priceOverride: tc.priceOverride,
                    })) || [],
                }))
            };
        }

        const categoryTypes = Object.values(CategoryType);
        // Categories are seeded as a flat array (the shape the page reads on load); the page
        // reshapes them into Prisma create/update/delete before submit, so cast the seed data.
        const form = await superValidate(competitionData as any, zod4(CompetitionEditSchema));

        return {
            form,
            unitRate: UNIT_RATE_EUR,
            officialLeagues: competitionId ? await getCompetitionLeagues(competitionId) : [],
            props: {
                categoryTypes,
                participantTags: PARTICIPANT_TAG_TYPES
            }
        };

    } catch (err) {
        if (err && typeof err === 'object' && 'status' in err) throw err;
        console.error('Error loading competition for edit:', err);
        throw error(500, { message: 'Unable to load competition. Please try again later.', code: 'DB_ERROR' });
    }
}

const create_update_competition: Action = async ({ locals, request, params }) => {
    const user = locals.user;
    if (!user) {
        return fail(401, { error_message: "User not authenticated" });
    }

    const competitionId = parseInt(params.id ?? '0');
    const form = await superValidate(request, zod4(CompetitionEditSchema));
    const formData = form.data as CompetitionEditData;

    if (!form.valid) {
        console.error('competition/edit/+page.server.ts: on action form not valid', JSON.stringify(form.errors, null, 2));
        return message(form, {success: false, message: "Form is not valid"});
    }

    // Upload or resolve existing Cloudinary image
    const imageResult = await resolveImageUpload(formData.image_cld_id);
    if (imageResult.error) {
        return message(form, {success: false, message: imageResult.error});
    }
    formData.image_cld_id = imageResult.publicId;

    // Remove id from form data as Prisma doesn't allow it in update data. `registrationOpen` is
    // form-only (no Competition column): on create it opens/closes every new category; on edit new
    // categories keep the closed default and are opened from manage-registrations (#90).
    const { id, registrationOpen, ...competitionData } = formData;
    if (!competitionId && registrationOpen && competitionData.categories?.create) {
        competitionData.categories.create = competitionData.categories.create.map((cat) => ({ ...cat, registrationOpen: true }));
    }

    // Transform puzzleIds into Prisma connect operations for each category
    transformPuzzleIds(competitionData.categories);

    // Transform per-category tag selections into nested TagCategory writes
    transformTagCategories(competitionData.categories);

    // Auto-compute competition startDate/endDate from category datetimes
    autoComputeDateBounds(competitionData);

    // Snapshot stored start times so a moved Category gets its table reminder rescheduled (#103).
    const previousStartTimes = competitionId
        ? new Map((await prisma.category.findMany({ where: { competitionId }, select: { id: true, startTime: true } }))
            .map((c) => [c.id, c.startTime.getTime()]))
        : new Map<number, number>();

    // competitionData is reshaped into Prisma's nested-write form by the transforms above.
    const result = await updateCompetition(competitionId, competitionData as unknown as Prisma.CompetitionUpdateInput);

    if (!result.success) {
        return message(form, {success: false, message: "Something went wrong"});
    }

    for (const { where, data } of competitionData.categories?.update ?? []) {
        const previous = previousStartTimes.get(where.id);
        if (previous !== undefined && new Date(data.startTime).getTime() !== previous) {
            await scheduleTableReminder(where.id, { db: prisma as any });
        }
    }

    // Official territorial leagues follow country / postal code / start date (idempotent; a
    // failure here must not undo the saved competition).
    const savedCompetitionId = result.data?.competition.id;
    if (savedCompetitionId) {
        try {
            await syncCompetitionLeagues(savedCompetitionId);
        } catch (err) {
            console.error('competition/edit/+page.server.ts: league sync failed', err);
        }
    }

    const posthog = getPostHogClient();
    posthog.capture({
        distinctId: user.id,
        // Distinguish the create endpoint of the priming funnel (P3) from edits.
        event: params.id ? 'competition_updated' : 'competition_created',
        properties: {
            competition_id: result.data?.competition.id
        }
    });

    return message(form, {success: result.success, message: "Competition updated successfully", id: result.data?.competition.id});
}

export const actions: Actions = { create_update_competition }
