import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchUsers } from '$lib/database/db_user';

/**
 * User picker search (registration teammates, organizer judges). Matches names by substring
 * or an exact email address, and returns only id, name and image — see `searchUsers`.
 */
export const GET: RequestHandler = async (event) => {
    const query = event.url.searchParams.get('q') ?? '';

    try {
        const users = await searchUsers(query);
        return json({ users: users.map(({ id, name, image }) => ({ id, name, image })) });
    } catch (error) {
        console.error('Error searching users:', error);
        return json({ users: [], error: 'Failed to search users' }, { status: 500 });
    }
};
