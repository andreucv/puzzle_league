import { describe, it, expect } from 'vitest';
import {
	TERRITORIES,
	childTerritories,
	getTerritory,
	hasValidSpanishPostalCode,
	territoriesForPostalCode
} from './territories';

describe('TERRITORIES', () => {
	it('has unique codes and every prefix exactly once per level', () => {
		const codes = TERRITORIES.map((t) => t.code);
		expect(new Set(codes).size).toBe(codes.length);

		const communityPrefixes = TERRITORIES.filter((t) => t.level === 'community').flatMap((t) => t.postalPrefixes);
		expect(new Set(communityPrefixes).size).toBe(communityPrefixes.length);
		expect(communityPrefixes.length).toBe(52);
		expect(getTerritory('ES')!.postalPrefixes.length).toBe(52);
	});

	it('every non-state territory points at an existing parent', () => {
		for (const t of TERRITORIES) {
			if (t.level === 'state') continue;
			expect(getTerritory(t.parent!)).toBeDefined();
		}
	});

	it('community prefixes are the union of their provinces', () => {
		expect(getTerritory('ES-CT')!.postalPrefixes).toEqual(['08', '17', '25', '43']);
		expect(getTerritory('ES-AR')!.postalPrefixes).toEqual(['22', '44', '50']);
		expect(getTerritory('ES-VC')!.postalPrefixes).toEqual(['03', '12', '46']);
		expect(getTerritory('ES-MC')!.postalPrefixes).toEqual(['30']);
	});

	it('single-province communities have no province child', () => {
		expect(childTerritories('ES-MD')).toEqual([]);
		expect(childTerritories('ES-CT').map((t) => t.code).sort()).toEqual(['ES-B', 'ES-GI', 'ES-L', 'ES-T']);
	});
});

describe('territoriesForPostalCode', () => {
	it('returns the nested chain, most specific first', () => {
		expect(territoriesForPostalCode('ES', '08201').map((t) => t.code)).toEqual(['ES-B', 'ES-CT', 'ES']);
	});

	it('returns community and state for a single-province community', () => {
		expect(territoriesForPostalCode('ES', '28001').map((t) => t.code)).toEqual(['ES-MD', 'ES']);
	});

	it('is empty outside Spain or for malformed postal codes', () => {
		expect(territoriesForPostalCode('FR', '08201')).toEqual([]);
		expect(territoriesForPostalCode('ES', '0820')).toEqual([]);
		expect(territoriesForPostalCode('ES', '99000')).toEqual([]);
		expect(territoriesForPostalCode('ES', null)).toEqual([]);
		expect(territoriesForPostalCode(null, '08201')).toEqual([]);
	});

	it('tolerates surrounding whitespace', () => {
		expect(territoriesForPostalCode('ES', ' 17001 ').map((t) => t.code)).toEqual(['ES-GI', 'ES-CT', 'ES']);
	});
});

describe('hasValidSpanishPostalCode', () => {
	it('accepts known prefixes only', () => {
		expect(hasValidSpanishPostalCode('ES', '43001')).toBe(true);
		expect(hasValidSpanishPostalCode('ES', '53001')).toBe(false);
		expect(hasValidSpanishPostalCode('ES', '')).toBe(false);
		expect(hasValidSpanishPostalCode('PT', '43001')).toBe(false);
	});
});
