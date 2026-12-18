import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from 'slonik';
import * as z from 'zod';
import { imageLibraryDirectory, planTemplateMotifs } from '@knot-dots/app/src/lib/imageLibrary.ts';
import { anyContainer, isIndicatorContainer } from '@knot-dots/app/src/lib/models.ts';
import { getPool, updateContainer } from './db.ts';

// Gives the indicator templates of the indicator sets (SDG, MPSC, SUMP …) the motif the package names
// for them in verzeichnis.json, so that they and the indicators made from them show a picture.
//
//   npm run image-library-motifs --workspace import -- <folder of the package>            shows what would change
//   npm run image-library-motifs --workspace import -- <folder of the package> --apply    writes it
//   npm run image-library-motifs --workspace import -- <folder of the package> --remove   takes these motifs away
//
// A motif is only set where a template shows none yet; a motif someone chose stays. --remove takes
// away exactly the motifs of the package, for example before rolling back to code without pictures.
// Every change is a new revision with the users of the template carried over. Lists read indicators
// from the search index, so run index-containers-to-elasticsearch afterwards.

(async function main() {
	const folder = process.argv[2];
	const apply = process.argv.includes('--apply');
	const remove = process.argv.includes('--remove');
	if (apply && remove) {
		throw new Error('Use either --apply or --remove.');
	}
	if (!folder || folder.startsWith('--')) {
		throw new Error('Name the folder of the package, for example ausgabe/paket/2026.12.1.');
	}

	const { templates, version } = imageLibraryDirectory.parse(
		JSON.parse(await readFile(join(folder, 'verzeichnis.json'), 'utf-8'))
	);

	const pool = await getPool();
	const containers = await pool.any(sql.type(anyContainer)`
		SELECT c.*,
			coalesce(
				json_agg(json_build_object('predicate', cu.predicate, 'subject', cu.subject))
					FILTER (WHERE cu.object IS NOT NULL),
				'[]'
			) AS "user"
		FROM container c
		LEFT JOIN container_user cu ON cu.object = c.revision
		WHERE c.guid = ANY(${sql.array(
			templates.map((t) => t.guid),
			'uuid'
		)})
			AND c.valid_currently
			AND NOT c.deleted
		GROUP BY c.revision
	`);
	const byGuid = new Map(containers.map((c) => [c.guid, c]));

	const decisions = planTemplateMotifs(templates, byGuid);
	const count = (kind: string) => decisions.filter((d) => d.kind === kind).length;
	console.log(`Package ${version}: ${templates.length} templates`);
	console.log(`  set:           ${count('set')}${apply ? '' : ' (written with --apply)'}`);
	console.log(`  unchanged:     ${count('unchanged')}`);
	console.log(`  kept:          ${count('kept')} (another motif was chosen)`);
	console.log(`  missing:       ${count('missing')} (no such indicator here)`);
	console.log(`  not indicator: ${count('not_indicator')}`);
	for (const d of decisions.filter((d) => d.kind === 'kept' || d.kind === 'not_indicator')) {
		console.log(`  ${d.kind} ${d.guid} ${d.motif}: ${d.kind === 'kept' ? d.current : d.type}`);
	}

	if (!apply && !remove) {
		return;
	}

	// A template edited since it was read above keeps that edit and is left out; the lock keeps the
	// application from saving it until this transaction is done.
	let written = 0;
	const skipped: string[] = [];
	await pool.transaction(async (tx) => {
		for (const d of decisions.filter((d) => d.kind === (remove ? 'unchanged' : 'set'))) {
			const container = byGuid.get(d.guid);
			if (!container || !isIndicatorContainer(container)) {
				continue;
			}
			const current = await tx.maybeOneFirst(sql.type(z.object({ revision: z.number() }))`
				SELECT revision FROM container WHERE guid = ${d.guid} AND valid_currently FOR UPDATE
			`);
			if (current !== container.revision) {
				skipped.push(d.guid);
				continue;
			}
			const { libraryImage: _, ...payload } = container.payload;
			await updateContainer({
				...container,
				payload: remove ? payload : { ...payload, libraryImage: { motif: d.motif } }
			})(tx);
			written += 1;
		}
	});
	for (const guid of skipped) {
		console.log(`  skipped ${guid}: changed meanwhile, run the command again`);
	}
	console.log(
		`Wrote ${written} new revisions. Run index-containers-to-elasticsearch so that lists show them.`
	);
})()
	.catch((e) => {
		console.error(e instanceof Error ? e.message : e);
		process.exitCode = 1;
	})
	.finally(async () => {
		await (await getPool()).end();
	});
