import { describe, it, expect, vi } from 'vitest';
import { prismaMock } from '$tests/mocks/prisma';

vi.mock('$lib/database/create_prisma_client', () => ({ prisma: prismaMock, accelerateEnabled: false }));

import { GET } from './+server';

function makeEvent(q?: string) {
	const url = new URL('http://localhost/api/users/search');
	if (q !== undefined) url.searchParams.set('q', q);
	return { url, locals: { user: { id: 'caller-1' } } } as any;
}

function findManyArgs() {
	return prismaMock.user.findMany.mock.calls[0][0] as any;
}

describe('GET /api/users/search', () => {
	it('Given no query, when searching, then returns no users without hitting the database', async () => {
		const response = await GET(makeEvent());

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ users: [] });
		expect(prismaMock.user.findMany).not.toHaveBeenCalled();
	});

	it('Given a query shorter than 3 chars after trimming, when searching, then returns no users without hitting the database', async () => {
		const response = await GET(makeEvent('  ab '));

		expect(await response.json()).toEqual({ users: [] });
		expect(prismaMock.user.findMany).not.toHaveBeenCalled();
	});

	it('Given a name query, when searching, then matches name only, capped at 5 and ordered by name', async () => {
		prismaMock.user.findMany.mockResolvedValue([]);

		await GET(makeEvent(' and '));

		const args = findManyArgs();
		expect(args.where).toEqual({ name: { contains: 'and', mode: 'insensitive' } });
		expect(args.take).toBe(5);
		expect(args.orderBy).toEqual({ name: 'asc' });
		expect(args.select).toEqual({ id: true, name: true, image: true });
	});

	it('Given a full email, when searching, then matches that exact email only (case-insensitive)', async () => {
		prismaMock.user.findMany.mockResolvedValue([]);

		await GET(makeEvent('Friend@Mail.com'));

		expect(findManyArgs().where).toEqual({ email: { equals: 'Friend@Mail.com', mode: 'insensitive' } });
	});

	it('Given a partial email, when searching, then uses exact email matching and never a substring match', async () => {
		prismaMock.user.findMany.mockResolvedValue([]);

		await GET(makeEvent('andreu@gma'));

		const args = findManyArgs();
		expect(args.where).toEqual({ email: { equals: 'andreu@gma', mode: 'insensitive' } });
		expect(JSON.stringify(args)).not.toContain('contains');
	});

	it('Given matching users, when searching, then returns only id, name and image', async () => {
		prismaMock.user.findMany.mockResolvedValue([
			{ id: 'u1', name: 'Andreu', image: null, email: 'andreu@mail.com' }
		] as never);

		const response = await GET(makeEvent('andreu'));
		const body = await response.json();

		expect(body.users).toHaveLength(1);
		expect(Object.keys(body.users[0]).sort()).toEqual(['id', 'image', 'name']);
	});

	it('Given the database fails, when searching, then returns 500 with an empty list', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		prismaMock.user.findMany.mockRejectedValue(new Error('db down'));

		const response = await GET(makeEvent('andreu'));

		expect(response.status).toBe(500);
		expect(await response.json()).toEqual({ users: [], error: 'Failed to search users' });
	});
});
