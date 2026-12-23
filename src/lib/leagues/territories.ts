/**
 * Platform-defined territories for official territorial leagues.
 *
 * Pure data + matchers, no I/O. Spanish postal codes start with the INE province code, so a
 * territory is the set of two-digit postal prefixes it covers. Territories are nested:
 * province → autonomous community → state. Single-province communities (Asturias, Cantabria,
 * La Rioja, Madrid, Murcia, Navarra, Illes Balears) and the autonomous cities (Ceuta, Melilla)
 * are defined once, at community level, so the same area never gets two leagues.
 *
 * Codes follow ISO 3166-2:ES. Names are the official names (not translated); the league `name`
 * is what admins localize.
 */

export type TerritoryLevel = 'state' | 'community' | 'province';

export interface Territory {
	code: string;
	name: string;
	level: TerritoryLevel;
	parent: string | null;
	postalPrefixes: string[];
}

export const SPAIN_CODE = 'ES';

interface ProvinceSeed {
	code: string;
	name: string;
	prefix: string;
	community: string;
}

interface CommunitySeed {
	code: string;
	name: string;
}

const COMMUNITIES: CommunitySeed[] = [
	{ code: 'ES-AN', name: 'Andalucía' },
	{ code: 'ES-AR', name: 'Aragón' },
	{ code: 'ES-AS', name: 'Principado de Asturias' },
	{ code: 'ES-IB', name: 'Illes Balears' },
	{ code: 'ES-CN', name: 'Canarias' },
	{ code: 'ES-CB', name: 'Cantabria' },
	{ code: 'ES-CL', name: 'Castilla y León' },
	{ code: 'ES-CM', name: 'Castilla-La Mancha' },
	{ code: 'ES-CT', name: 'Catalunya' },
	{ code: 'ES-VC', name: 'Comunitat Valenciana' },
	{ code: 'ES-EX', name: 'Extremadura' },
	{ code: 'ES-GA', name: 'Galicia' },
	{ code: 'ES-RI', name: 'La Rioja' },
	{ code: 'ES-MD', name: 'Comunidad de Madrid' },
	{ code: 'ES-MC', name: 'Región de Murcia' },
	{ code: 'ES-NC', name: 'Comunidad Foral de Navarra' },
	{ code: 'ES-PV', name: 'Euskadi' },
	{ code: 'ES-CE', name: 'Ceuta' },
	{ code: 'ES-ML', name: 'Melilla' }
];

/**
 * Multi-province communities list their provinces here. Single-province communities and the
 * autonomous cities are not repeated as provinces; their prefix is attached directly below.
 */
const PROVINCES: ProvinceSeed[] = [
	// Andalucía
	{ code: 'ES-AL', name: 'Almería', prefix: '04', community: 'ES-AN' },
	{ code: 'ES-CA', name: 'Cádiz', prefix: '11', community: 'ES-AN' },
	{ code: 'ES-CO', name: 'Córdoba', prefix: '14', community: 'ES-AN' },
	{ code: 'ES-GR', name: 'Granada', prefix: '18', community: 'ES-AN' },
	{ code: 'ES-H', name: 'Huelva', prefix: '21', community: 'ES-AN' },
	{ code: 'ES-J', name: 'Jaén', prefix: '23', community: 'ES-AN' },
	{ code: 'ES-MA', name: 'Málaga', prefix: '29', community: 'ES-AN' },
	{ code: 'ES-SE', name: 'Sevilla', prefix: '41', community: 'ES-AN' },
	// Aragón
	{ code: 'ES-HU', name: 'Huesca', prefix: '22', community: 'ES-AR' },
	{ code: 'ES-TE', name: 'Teruel', prefix: '44', community: 'ES-AR' },
	{ code: 'ES-Z', name: 'Zaragoza', prefix: '50', community: 'ES-AR' },
	// Canarias
	{ code: 'ES-GC', name: 'Las Palmas', prefix: '35', community: 'ES-CN' },
	{ code: 'ES-TF', name: 'Santa Cruz de Tenerife', prefix: '38', community: 'ES-CN' },
	// Castilla y León
	{ code: 'ES-AV', name: 'Ávila', prefix: '05', community: 'ES-CL' },
	{ code: 'ES-BU', name: 'Burgos', prefix: '09', community: 'ES-CL' },
	{ code: 'ES-LE', name: 'León', prefix: '24', community: 'ES-CL' },
	{ code: 'ES-P', name: 'Palencia', prefix: '34', community: 'ES-CL' },
	{ code: 'ES-SA', name: 'Salamanca', prefix: '37', community: 'ES-CL' },
	{ code: 'ES-SG', name: 'Segovia', prefix: '40', community: 'ES-CL' },
	{ code: 'ES-SO', name: 'Soria', prefix: '42', community: 'ES-CL' },
	{ code: 'ES-VA', name: 'Valladolid', prefix: '47', community: 'ES-CL' },
	{ code: 'ES-ZA', name: 'Zamora', prefix: '49', community: 'ES-CL' },
	// Castilla-La Mancha
	{ code: 'ES-AB', name: 'Albacete', prefix: '02', community: 'ES-CM' },
	{ code: 'ES-CR', name: 'Ciudad Real', prefix: '13', community: 'ES-CM' },
	{ code: 'ES-CU', name: 'Cuenca', prefix: '16', community: 'ES-CM' },
	{ code: 'ES-GU', name: 'Guadalajara', prefix: '19', community: 'ES-CM' },
	{ code: 'ES-TO', name: 'Toledo', prefix: '45', community: 'ES-CM' },
	// Catalunya
	{ code: 'ES-B', name: 'Barcelona', prefix: '08', community: 'ES-CT' },
	{ code: 'ES-GI', name: 'Girona', prefix: '17', community: 'ES-CT' },
	{ code: 'ES-L', name: 'Lleida', prefix: '25', community: 'ES-CT' },
	{ code: 'ES-T', name: 'Tarragona', prefix: '43', community: 'ES-CT' },
	// Comunitat Valenciana
	{ code: 'ES-A', name: 'Alacant', prefix: '03', community: 'ES-VC' },
	{ code: 'ES-CS', name: 'Castelló', prefix: '12', community: 'ES-VC' },
	{ code: 'ES-V', name: 'València', prefix: '46', community: 'ES-VC' },
	// Extremadura
	{ code: 'ES-BA', name: 'Badajoz', prefix: '06', community: 'ES-EX' },
	{ code: 'ES-CC', name: 'Cáceres', prefix: '10', community: 'ES-EX' },
	// Galicia
	{ code: 'ES-C', name: 'A Coruña', prefix: '15', community: 'ES-GA' },
	{ code: 'ES-LU', name: 'Lugo', prefix: '27', community: 'ES-GA' },
	{ code: 'ES-OR', name: 'Ourense', prefix: '32', community: 'ES-GA' },
	{ code: 'ES-PO', name: 'Pontevedra', prefix: '36', community: 'ES-GA' },
	// Euskadi
	{ code: 'ES-VI', name: 'Araba/Álava', prefix: '01', community: 'ES-PV' },
	{ code: 'ES-BI', name: 'Bizkaia', prefix: '48', community: 'ES-PV' },
	{ code: 'ES-SS', name: 'Gipuzkoa', prefix: '20', community: 'ES-PV' }
];

/** Prefixes of single-province communities and autonomous cities (no province entry). */
const SINGLE_PREFIX_COMMUNITIES: Record<string, string> = {
	'ES-AS': '33',
	'ES-IB': '07',
	'ES-CB': '39',
	'ES-RI': '26',
	'ES-MD': '28',
	'ES-MC': '30',
	'ES-NC': '31',
	'ES-CE': '51',
	'ES-ML': '52'
};

function buildTerritories(): Territory[] {
	const communityPrefixes = new Map<string, string[]>();
	for (const p of PROVINCES) {
		communityPrefixes.set(p.community, [...(communityPrefixes.get(p.community) ?? []), p.prefix]);
	}
	for (const [code, prefix] of Object.entries(SINGLE_PREFIX_COMMUNITIES)) {
		communityPrefixes.set(code, [prefix]);
	}

	const communities: Territory[] = COMMUNITIES.map((c) => ({
		code: c.code,
		name: c.name,
		level: 'community',
		parent: SPAIN_CODE,
		postalPrefixes: [...(communityPrefixes.get(c.code) ?? [])].sort()
	}));

	const provinces: Territory[] = PROVINCES.map((p) => ({
		code: p.code,
		name: p.name,
		level: 'province',
		parent: p.community,
		postalPrefixes: [p.prefix]
	}));

	const state: Territory = {
		code: SPAIN_CODE,
		name: 'España',
		level: 'state',
		parent: null,
		postalPrefixes: communities.flatMap((c) => c.postalPrefixes).sort()
	};

	return [state, ...communities, ...provinces];
}

export const TERRITORIES: readonly Territory[] = buildTerritories();

const BY_CODE = new Map(TERRITORIES.map((t) => [t.code, t]));

export function getTerritory(code: string): Territory | undefined {
	return BY_CODE.get(code);
}

export function childTerritories(code: string): Territory[] {
	return TERRITORIES.filter((t) => t.parent === code);
}

const SPANISH_POSTAL_CODE = /^\d{5}$/;

/** True when the competition is in Spain and has a 5-digit postal code with a known prefix. */
export function hasValidSpanishPostalCode(country: string | null | undefined, postalCode: string | null | undefined): boolean {
	if (country !== SPAIN_CODE || !postalCode) return false;
	const trimmed = postalCode.trim();
	if (!SPANISH_POSTAL_CODE.test(trimmed)) return false;
	return getTerritory(SPAIN_CODE)!.postalPrefixes.includes(trimmed.slice(0, 2));
}

/**
 * Territories containing a location, most specific first (province → community → state).
 * Empty when the location is not a valid Spanish postal code.
 */
export function territoriesForPostalCode(country: string | null | undefined, postalCode: string | null | undefined): Territory[] {
	if (!hasValidSpanishPostalCode(country, postalCode)) return [];
	const prefix = postalCode!.trim().slice(0, 2);
	const matches = TERRITORIES.filter((t) => t.postalPrefixes.includes(prefix));
	const order: Record<TerritoryLevel, number> = { province: 0, community: 1, state: 2 };
	return matches.sort((a, b) => order[a.level] - order[b.level]);
}
