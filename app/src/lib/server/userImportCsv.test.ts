import { expect, test } from 'vitest';
import { memberRoles } from '$lib/models';
import { parseUserImportCsv } from '$lib/server/userImportCsv';

test('reads the columns by their German or English names in any order', () => {
	const csv = [
		'﻿Rolle;E-Mail-Adresse;Organisations-Ebene',
		'Mitarbeit;anna@example.org;Bauamt',
		';;',
		'',
		';"bob@example.org";"Umwelt; Klima"'
	].join('\r\n');

	expect(parseUserImportCsv(csv)).toEqual({
		issues: [],
		rows: [
			{
				email: 'anna@example.org',
				line: 2,
				role: memberRoles.enum.collaborator,
				unit: 'Bauamt'
			},
			{
				email: 'bob@example.org',
				line: 5,
				role: memberRoles.enum.observer,
				unit: 'Umwelt; Klima'
			}
		]
	});
});

test('makes the role column optional', () => {
	expect(parseUserImportCsv('Email,Organizational unit\nanna@example.org,Bauamt\n')).toEqual({
		issues: [],
		rows: [{ email: 'anna@example.org', line: 2, role: memberRoles.enum.observer, unit: 'Bauamt' }]
	});
});

test('reads roles by their key or label in either language and addresses in any case', () => {
	const csv = [
		'Email;Unit;Role',
		'Anna@Example.org;Bauamt;Leitung',
		'bob@example.org;Bauamt;HEAD',
		'carla@example.org;Bauamt;administrator',
		'dora@example.org;Bauamt;Beobachtung'
	].join('\n');

	expect(parseUserImportCsv(csv).rows.map(({ email, role }) => [email, role])).toEqual([
		['anna@example.org', memberRoles.enum.head],
		['bob@example.org', memberRoles.enum.head],
		['carla@example.org', memberRoles.enum.administrator],
		['dora@example.org', memberRoles.enum.observer]
	]);
});

test('reports rows with an invalid address or an unknown role and keeps the others', () => {
	const csv = [
		'Email;Unit;Role',
		'anna;Bauamt;',
		'bob@example.org;Bauamt;Chef',
		'carla;Bauamt;Chefin',
		'dora@example.org;Bauamt;'
	].join('\n');

	expect(parseUserImportCsv(csv)).toEqual({
		issues: [
			{ code: 'invalid_email', line: 2, value: 'anna' },
			{ code: 'unknown_role', line: 3, value: 'Chef' },
			{ code: 'invalid_email', line: 4, value: 'carla' },
			{ code: 'unknown_role', line: 4, value: 'Chefin' }
		],
		rows: [{ email: 'dora@example.org', line: 5, role: memberRoles.enum.observer, unit: 'Bauamt' }]
	});
});

test('reports missing columns', () => {
	expect(parseUserImportCsv('Name;Rolle\nAnna;Leitung\n').issues).toEqual([
		{ code: 'missing_column', line: 1, value: 'email' },
		{ code: 'missing_column', line: 1, value: 'unit' }
	]);
});

test('reports a file it cannot parse', () => {
	expect(parseUserImportCsv('email,unit\nanna@example.org,"Bauamt\n').issues).toEqual([
		expect.objectContaining({ code: 'malformed', line: 2 })
	]);
});
