import unknownCustomProperties from './stylelint/no-unknown-custom-properties.js';

// Steps of the palette in app.css, such as var(--color-gray-500)
const palette = '/var\\(\\s*--color-([a-z]+-\\d{3}|white|black)\\b/';
const fixedColors = [
	'/#[\\da-f]{3,8}\\b/i',
	'/\\b(rgb|hsl)a?\\((?!from var)/i',
	'/(?<![\\w-])(white|black)(?![\\w-])/i'
];

const colors = {
	severity: 'warning',
	message: (property, value) =>
		`Use a semantic color token such as var(--color-text-default) instead of "${value}" for "${property}"`
};

const units = {
	severity: 'warning',
	message: (property, unit) => `Use rem instead of ${unit} for "${property}"`
};

/** @type {import('stylelint').Config} */
export default {
	customSyntax: 'postcss-html',
	plugins: [unknownCustomProperties],
	rules: {
		'knot-dots/no-unknown-custom-properties': true,
		// Custom properties are exempt, because app.css defines the tokens with them
		'declaration-property-value-disallowed-list': [
			{ '/^(?!--)/': [palette, ...fixedColors] },
			colors
		],
		'declaration-property-unit-disallowed-list': [
			{ 'font-size': ['px'], '/^(margin|padding)/': ['px'], '/gap$/': ['px'] },
			units
		]
	},
	overrides: [
		{
			files: ['**/*.css'],
			customSyntax: 'postcss'
		},
		{
			files: ['**/*.svelte'],
			rules: {
				'declaration-property-value-disallowed-list': [{ '/./': [palette, ...fixedColors] }, colors]
			}
		}
	]
};
