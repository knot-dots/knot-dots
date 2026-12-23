import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import stylelint from 'stylelint';

const ruleName = 'knot-dots/no-unknown-custom-properties';
const messages = stylelint.utils.ruleMessages(ruleName, {
	rejected: (name) => `"${name}" is not defined anywhere in src and var() has no fallback`
});

const src = join(import.meta.dirname, '../src');

// Components also set custom properties in their markup, as style:--name={…},
// style="--name: …" or a component's --name="…", so the rule cannot rely on
// the declarations that stylelint sees in a single file.
const declaration = /(?<![\w-])(--[\w-]+)\s*[:=]|style:(--[\w-]+)/g;
// A name with a fallback is a component's way to let its parent set a value
const reference = /var\(\s*(--[\w-]+)\s*\)/g;

let known;

function knownCustomProperties() {
	if (!known) {
		known = new Set();
		for (const file of readdirSync(src, { recursive: true })) {
			if (!/\.(css|svelte)$/.test(file)) {
				continue;
			}
			for (const match of readFileSync(join(src, file), 'utf8').matchAll(declaration)) {
				known.add(match[1] ?? match[2]);
			}
		}
	}
	return known;
}

const rule = (primary) => (root, result) => {
	if (!stylelint.utils.validateOptions(result, ruleName, { actual: primary, possible: [true] })) {
		return;
	}
	root.walkDecls((node) => {
		for (const [word, name] of node.value.matchAll(reference)) {
			if (!knownCustomProperties().has(name)) {
				stylelint.utils.report({
					message: messages.rejected,
					messageArgs: [name],
					node,
					result,
					ruleName,
					word
				});
			}
		}
	});
};

rule.ruleName = ruleName;
rule.messages = messages;

export default stylelint.createPlugin(ruleName, rule);
