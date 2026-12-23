/**
 * Demo data to look at the leagues screens as a regular participant. LOCAL databases only.
 *
 * Marta (Barcelona) competes mostly in Catalonia and twice in Madrid, over two seasons. Only users,
 * competitions, entries and finish times are written here: the points and standings are calculated
 * by the app's own `recalculateSeason`.
 *
 * Use a dedicated, empty database (it refuses to run when there is already a league):
 *
 *     createdb puzzleleague_ux
 *     export DATABASE_URL=postgresql://localhost/puzzleleague_ux DATABASE_ACCELERATE_URL=postgresql://localhost/puzzleleague_ux
 *     npx prisma migrate deploy
 *     npx tsx scripts/db_migration/action_seed_leagues_demo.ts
 */
import 'dotenv/config';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { prisma } from '../../src/lib/database/create_prisma_client';
import { territoriesForPostalCode } from '../../src/lib/leagues/territories';
import { recalculateSeason } from '../../src/lib/services/league-standings';

const DEMO_EMAIL = 'marta.demo@example.com';
const DEMO_PASSWORD = 'marta-demo-pass';

// The same resolution as create_prisma_client.ts: check the database that will really be used.
const databaseUrl = process.env.DATABASE_ACCELERATE_URL || process.env.DATABASE_URL_POOLED || '';
if (!['localhost', '127.0.0.1'].includes(URL.parse(databaseUrl)?.hostname ?? '')) {
	console.error('This script is intended for LOCAL databases only.');
	process.exit(1);
}

const auth = betterAuth({
	baseURL: 'http://localhost',
	secret: process.env.BETTER_AUTH_SECRET!,
	database: prismaAdapter(prisma, { provider: 'postgresql' }),
	emailAndPassword: { enabled: true }
});

const LEAGUES = [
	{ name: 'Liga de España', territoryCode: 'ES' },
	{ name: 'Lliga de Catalunya', territoryCode: 'ES-CT' },
	{ name: 'Lliga de Barcelona', territoryCode: 'ES-B' },
	{ name: 'Liga de Madrid', territoryCode: 'ES-MD' },
	{ name: 'Liga de Andalucía', territoryCode: 'ES-AN' }
];

const YEAR = new Date().getFullYear();

/** `marta`: her base time in minutes for each category, null when she did not take part. */
interface DemoCompetition {
	name: string;
	location: string;
	postalCode: string;
	date: [year: number, month: number, day: number];
	individual: number | null;
	pairs?: number | null;
	/** Marta ran out of time in the individual category, with this many pieces placed. */
	pieces?: number;
}

const COMPETITIONS: DemoCompetition[] = [
	{ name: 'Open Puzzle Gràcia', location: 'Barcelona', postalCode: '08012', date: [YEAR, 1, 24], individual: 58, pairs: 47 },
	{ name: 'Trencaclosques Sabadell', location: 'Sabadell', postalCode: '08201', date: [YEAR, 2, 21], individual: 55 },
	{ name: 'Madrid Puzzle Open', location: 'Madrid', postalCode: '28004', date: [YEAR, 3, 14], individual: 61 },
	{ name: 'Puzzle Girona Primavera', location: 'Girona', postalCode: '17001', date: [YEAR, 4, 11], individual: 53, pairs: 44 },
	{ name: 'Sant Jordi Speed Puzzle', location: 'Barcelona', postalCode: '08001', date: [YEAR, 4, 25], individual: 51, pairs: 43 },
	{ name: 'Copa Puzzle Sevilla', location: 'Sevilla', postalCode: '41001', date: [YEAR, 5, 9], individual: null, pairs: null },
	{ name: 'Terrassa Puzzle Day', location: 'Terrassa', postalCode: '08221', date: [YEAR, 5, 23], individual: 0, pieces: 412 },
	{ name: 'Puzzle Tarraco', location: 'Tarragona', postalCode: '43001', date: [YEAR, 6, 13], individual: 50 },
	{ name: 'Valencia Puzzle Fest', location: 'Valencia', postalCode: '46001', date: [YEAR, 6, 27], individual: null, pairs: null },
	{ name: 'Alcalá Speed Puzzling', location: 'Alcalá de Henares', postalCode: '28801', date: [YEAR, 7, 11], individual: null },
	{ name: 'Manresa Puzzle Cup', location: 'Manresa', postalCode: '08241', date: [YEAR, 9, 19], individual: 49, pairs: 41 },
	{ name: 'Costa Brava Puzzle', location: 'Blanes', postalCode: '17300', date: [YEAR, 10, 3], individual: 48 },
	{ name: 'Gran Premio de Madrid', location: 'Madrid', postalCode: '28013', date: [YEAR, 10, 24], individual: 52, pairs: 45 },
	{ name: 'Málaga Puzzle Challenge', location: 'Málaga', postalCode: '29001', date: [YEAR, 11, 7], individual: null },
	{ name: 'Campionat de Barcelona', location: 'Barcelona', postalCode: '08004', date: [YEAR, 11, 21], individual: 46, pairs: 40 },
	{ name: 'Mataró Puzzle Night', location: 'Mataró', postalCode: '08301', date: [YEAR, 12, 12], individual: null },
	{ name: 'Open Puzzle Gràcia', location: 'Barcelona', postalCode: '08012', date: [YEAR - 1, 2, 8], individual: 68 },
	{ name: 'Puzzle Girona Primavera', location: 'Girona', postalCode: '17001', date: [YEAR - 1, 4, 12], individual: 66 },
	{ name: 'Gran Premio de Madrid', location: 'Madrid', postalCode: '28013', date: [YEAR - 1, 10, 18], individual: null },
	{ name: 'Campionat de Barcelona', location: 'Barcelona', postalCode: '08004', date: [YEAR - 1, 11, 22], individual: 62 }
];

const UPCOMING = { name: 'Sant Silvestre Puzzle', location: 'Barcelona', postalCode: '08015' };

const NAMES = [
	'Laia Puig', 'Jordi Serra', 'Carmen Ortega', 'Pau Ferrer', 'Núria Casals', 'Álvaro Romero', 'Montse Riera',
	'Lucía Navarro', 'Oriol Bosch', 'Elena Prieto', 'Sergi Vila', 'Isabel Moreno', 'Aina Soler', 'David Gil',
	'Berta Roca', 'Rocío Vargas', 'Martí Coll', 'Pilar Santos', 'Gemma Font', 'Hugo Castillo', 'Clara Mas',
	'Andrés Molina', 'Mireia Pons', 'Teresa Iglesias', 'Roger Camps', 'Noelia Cruz', 'Èlia Batlle', 'Rubén Ibáñez',
	'Anna Vidal', 'Marcos Herrero', 'Joan Torrents', 'Beatriz Lozano', 'Queralt Sala', 'Iván Cano'
];

/** Small seeded generator, so that every run gives the same standings. */
let seed = 42;
function random(): number {
	seed = (seed * 1664525 + 1013904223) % 4294967296;
	return seed / 4294967296;
}

async function createUser(name: string, email: string, publicResults = true): Promise<string> {
	const { user } = await auth.api.signUpEmail({ body: { name, email, password: DEMO_PASSWORD } });
	const now = new Date();
	await prisma.user.update({
		where: { id: user.id },
		data: {
			emailVerified: true,
			publicResultsVisibility: publicResults,
			country: 'ES',
			postalCode: '08012',
			locale: 'en',
			phonePrefix: '+34',
			phoneNumber: '600000000',
			locationPromptLastChecked: now,
			phonePromptLastChecked: now,
			localePromptLastChecked: now,
			externalParticipantsLastChecked: now,
			emailVerificationPromptLastChecked: now,
			roleAssignments: { create: { role: 'PARTICIPANT' } }
		}
	});
	return user.id;
}

interface Rival {
	link: { users: { connect: { id: string } } } | { externalParticipants: { connect: { id: string } } };
	/** Two rivals of the same kind share a pairs entry. */
	id: string;
	external: boolean;
	speed: number;
	catalan: boolean;
}

async function main() {
	if ((await prisma.league.count()) > 0) throw new Error('This database already has leagues: use an empty one.');

	const organizerId = await createUser('Demo Organizer', 'organizer.demo@example.com');
	const martaId = await createUser('Marta Demo', DEMO_EMAIL);

	const rivals: Rival[] = [];
	for (const [i, name] of NAMES.entries()) {
		const common = { speed: 38 + i * 0.6, catalan: i % 3 !== 1 };
		if (i % 11 === 6) {
			const { id } = await prisma.externalParticipant.create({ data: { name, createdById: organizerId } });
			rivals.push({ ...common, id, external: true, link: { externalParticipants: { connect: { id } } } });
		} else {
			// Every ninth rival hides their name in public results.
			const id = await createUser(name, `rival${i}.demo@example.com`, i % 9 !== 5);
			rivals.push({ ...common, id, external: false, link: { users: { connect: { id } } } });
		}
	}

	const leagues = new Map<string, string>();
	for (const data of LEAGUES) {
		const league = await prisma.league.create({ data: { ...data, scoringMethod: 'SINGULARMENTS_TIME_GAP' } });
		leagues.set(data.territoryCode, league.id);
	}
	const linkToLeagues = async (competitionId: number, postalCode: string, season: number) => {
		for (const { code } of territoriesForPostalCode('ES', postalCode)) {
			const leagueId = leagues.get(code);
			if (leagueId) await prisma.leagueCompetition.create({ data: { leagueId, competitionId, season } });
		}
	};

	for (const demo of COMPETITIONS) {
		const [year, month, day] = demo.date;
		const at = (hour: number) => new Date(Date.UTC(year, month - 1, day, hour));
		const competition = await prisma.competition.create({
			data: {
				name: `${demo.name} ${year}`,
				location: demo.location,
				country: 'ES',
				postalCode: demo.postalCode,
				startDate: at(9),
				endDate: at(18),
				status: 'FINISHED',
				creatorId: organizerId
			}
		});
		await linkToLeagues(competition.id, demo.postalCode, year);

		const inCatalonia = ['08', '17', '25', '43'].includes(demo.postalCode.slice(0, 2));
		const attending = rivals.filter((rival) => random() < (rival.catalan === inCatalonia ? 0.9 : 0.2));

		const start = at(10);
		const individual = await prisma.category.create({
			data: {
				description: '', type: 'INDIVIDUAL', maxPartySize: 1, maxParties: 60, competitionId: competition.id,
				startTime: start, endTime: at(12), realStartTime: start, status: 'COMPLETE'
			}
		});
		const finish = (from: Date, minutes: number) => new Date(from.getTime() + Math.round(minutes * 60) * 1000);
		for (const rival of attending) {
			await prisma.entry.create({
				data: {
					categoryId: individual.id, creatorId: organizerId, status: 'CONFIRMED',
					finishTime: finish(start, rival.speed + random() * 10), ...rival.link
				}
			});
		}
		if (demo.individual !== null) {
			await prisma.entry.create({
				data: {
					categoryId: individual.id, creatorId: martaId, status: 'CONFIRMED', users: { connect: { id: martaId } },
					...(demo.pieces ? { nPiecesCompleted: demo.pieces } : { finishTime: finish(start, demo.individual) })
				}
			});
		}

		if (demo.pairs === undefined) continue;
		const pairsStart = at(15);
		const pairs = await prisma.category.create({
			data: {
				description: '', type: 'PAIRS', maxPartySize: 2, maxParties: 30, competitionId: competition.id,
				startTime: pairsStart, endTime: at(17), realStartTime: pairsStart, status: 'COMPLETE'
			}
		});
		const users = attending.filter((rival) => !rival.external);
		const partner = demo.pairs === null ? undefined : users.pop();
		if (demo.pairs !== null && partner) {
			await prisma.entry.create({
				data: {
					categoryId: pairs.id, creatorId: martaId, status: 'CONFIRMED',
					users: { connect: [{ id: martaId }, { id: partner.id }] }, finishTime: finish(pairsStart, demo.pairs)
				}
			});
		}
		for (let i = 0; i + 1 < users.length; i += 2) {
			const [a, b] = [users[i], users[i + 1]];
			await prisma.entry.create({
				data: {
					categoryId: pairs.id, creatorId: a.id, status: 'CONFIRMED', users: { connect: [{ id: a.id }, { id: b.id }] },
					finishTime: finish(pairsStart, (a.speed + b.speed) / 2 - 5 + random() * 8)
				}
			});
		}
	}

	// One competition ahead, in five days, so the league pages also have something upcoming.
	const next = new Date(Date.now() + 5 * 24 * 3600_000);
	const upcoming = await prisma.competition.create({
		data: {
			name: `${UPCOMING.name} ${next.getUTCFullYear()}`, location: UPCOMING.location, country: 'ES', postalCode: UPCOMING.postalCode,
			startDate: next, endDate: next, creatorId: organizerId,
			categories: { create: { description: '', type: 'INDIVIDUAL', maxPartySize: 1, maxParties: 60, startTime: next, endTime: next, registrationOpen: true } }
		}
	});
	await linkToLeagues(upcoming.id, UPCOMING.postalCode, next.getUTCFullYear());

	for (const leagueId of leagues.values()) {
		await recalculateSeason(leagueId, YEAR - 1, { allowLocked: true });
		await recalculateSeason(leagueId, YEAR);
	}

	const standings = await prisma.leagueStanding.findMany({
		where: { userId: martaId },
		include: { league: true },
		orderBy: [{ season: 'desc' }, { totalPoints: 'desc' }]
	});
	console.table(
		standings.map((s) => ({
			league: s.league.name, season: s.season, position: s.position, points: s.totalPoints, competitions: s.competitionsCount
		}))
	);
	console.log(`Log in as ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
	.catch((error) => {
		console.error(error);
		process.exitCode = 1;
	})
	.finally(() => prisma.$disconnect());
