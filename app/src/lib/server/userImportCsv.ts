import { CsvError, parse } from 'csv-parse/sync';
import type { z } from 'zod';
import de from '$lib/locales/de.json';
import en from '$lib/locales/en.json';
import { detectDelimiter } from '$lib/server/csv';
import { type UserImportIssue, type UserImportRow, userImportRow } from '$lib/userImportPlan';

type Column = 'email' | 'role' | 'unit';

function normalizeHeader(value: string) {
	return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

// the labels of the user management in both languages and common variants
const headers: Record<Column, string[]> = {
	email: ['email', 'e-mail', 'mail', de.user.email, en.user.email],
	role: ['role', 'rolle', de.user.role, en.user.role],
	unit: [
		'unit',
		'einheit',
		'organisationseinheit',
		'organization',
		'organisation',
		de.organizational_unit,
		en.organizational_unit
	]
};

const columnsByHeader = new Map<string, Column>(
	Object.entries(headers).flatMap(([column, names]) =>
		names.map((name) => [normalizeHeader(name), column as Column] as const)
	)
);

// the fields of a row that can be invalid on their own
const issueCodes = {
	email: 'invalid_email',
	role: 'unknown_role'
} satisfies Partial<Record<Column, UserImportIssue['code']>>;

/**
 * Reads the rows of a user import from a CSV file whose first line names the
 * columns for the email address, the organization or unit, and optionally the
 * role, in any order. Commas and semicolons both work as delimiters. Rows with
 * an invalid address or an unknown role are reported instead of returned.
 */
export function parseUserImportCsv(text: string): {
	issues: UserImportIssue[];
	rows: UserImportRow[];
} {
	let header: { columns: Set<Column>; line: number } | undefined;
	let records: z.input<typeof userImportRow>[];

	try {
		records = parse<z.input<typeof userImportRow>, Partial<Record<Column, string>>>(text, {
			bom: true,
			// the first column of each name counts, unknown columns are skipped
			columns: (cells: string[]) => {
				const columns = new Set<Column>();
				header = { columns, line: 1 };
				return cells.map((cell) => {
					const column = columnsByHeader.get(normalizeHeader(cell));
					if (!column || columns.has(column)) return undefined;
					columns.add(column);
					return column;
				});
			},
			delimiter: detectDelimiter(text.split('\n')[0] ?? ''),
			on_record: ({ email = '', role = '', unit = '' }, { lines }) => ({
				email,
				line: lines,
				role,
				unit
			}),
			relax_column_count: true,
			skip_empty_lines: true,
			skip_records_with_empty_values: true,
			trim: true
		});
	} catch (error) {
		if (error instanceof CsvError) {
			const line = typeof error.lines === 'number' ? error.lines : 1;
			return { issues: [{ code: 'malformed', line, value: error.message }], rows: [] };
		}
		throw error;
	}

	if (!header) {
		return { issues: [], rows: [] };
	}

	const { columns, line } = header;
	const missing = (['email', 'unit'] as const).filter((column) => !columns.has(column));
	if (missing.length > 0) {
		return {
			issues: missing.map((column) => ({ code: 'missing_column', line, value: column })),
			rows: []
		};
	}

	const issues: UserImportIssue[] = [];
	const rows: UserImportRow[] = [];

	for (const record of records) {
		const result = userImportRow.safeParse(record);
		if (result.success) {
			rows.push(result.data);
			continue;
		}
		for (const { path } of result.error.issues) {
			const field = path[0] as keyof typeof issueCodes;
			issues.push({ code: issueCodes[field], line: record.line, value: record[field] });
		}
	}

	return { issues, rows };
}
