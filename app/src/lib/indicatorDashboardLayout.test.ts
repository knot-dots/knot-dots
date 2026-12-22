import { describe, expect, test } from 'vitest';
import {
	blockOf,
	columnsFor,
	gapsOf,
	gridGapFor,
	heightSteps,
	insertionOf,
	isStacked,
	layout,
	type Placement,
	rowHeightFor,
	shownHeight,
	widthSteps
} from '$lib/indicatorDashboardLayout';

// Cards and placements in the notation of the spec: height/width, and row, columns from–to and
// height in rows. The spec writes the heights 1/4, 2/4 and 4/4 as s, m and l, and the widths
// 2/6, 3/6, 4/6 and 6/6 as 2, 3, 4 and full. A star marks a card that fits the height of its
// row. A number instead of a height is the rows of a card of its own height, such as a tile.
const heightOf = { s: '1/4', m: '2/4', l: '4/4' } as const;

const widthOf = { '2': '2/6', '3': '3/6', '4': '4/6', full: '6/6' } as const;

type Card = {
	fitHeight: boolean;
	height: (typeof heightOf)[keyof typeof heightOf];
	rows?: number;
	width: (typeof widthOf)[keyof typeof widthOf];
};

function cards(notation: string): Card[] {
	return notation.split(' ').map((card) => {
		const [height, width] = card.split('/') as [string, keyof typeof widthOf];
		const fitHeight = height.endsWith('*');
		const rows = Number.parseInt(height);
		return Number.isNaN(rows)
			? {
					fitHeight,
					height: heightOf[height.replace(/\*$/, '') as keyof typeof heightOf],
					width: widthOf[width]
				}
			: { fitHeight, height: '4/4', rows, width: widthOf[width] };
	});
}

// The layout of the cards, with the rows of their own where they have them
const placementsFor = (columns: number) => (items: Card[]) =>
	layout(
		items.map((item) => (item.rows ? { ...blockOf(item), rows: item.rows } : blockOf(item))),
		columns
	);

const arranged = (items: string, columns: number) => notation(placementsFor(columns)(cards(items)));

function notation(placements: Placement[]) {
	return placements
		.map(
			({ column, columnSpan, row, rowSpan }, i) =>
				`${'ABCDEFG'[i]} Z${row} S${column}-${column + columnSpan - 1} H${rowSpan}`
		)
		.join(' · ');
}

describe.each([
	[
		'T1',
		'l/2 l/2 l/2',
		'A Z1 S1-2 H4 · B Z1 S3-4 H4 · C Z1 S5-6 H4',
		'A Z1 S1-2 H4 · B Z1 S3-4 H4 · C Z5 S1-4 H4',
		'A Z1 S1-2 H4 · B Z5 S1-2 H4 · C Z9 S1-2 H4'
	],
	[
		'T2',
		'l/3 l/3',
		'A Z1 S1-3 H4 · B Z1 S4-6 H4',
		'A Z1 S1-2 H4 · B Z1 S3-4 H4',
		'A Z1 S1-2 H4 · B Z5 S1-2 H4'
	],
	[
		'T3',
		'l/4 l/2',
		'A Z1 S1-4 H4 · B Z1 S5-6 H4',
		'A Z1 S1-4 H4 · B Z5 S1-4 H4',
		'A Z1 S1-2 H4 · B Z5 S1-2 H4'
	],
	[
		'T4',
		'l/full l/2',
		'A Z1 S1-6 H4 · B Z5 S1-2 H4',
		'A Z1 S1-4 H4 · B Z5 S1-4 H4',
		'A Z1 S1-2 H4 · B Z5 S1-2 H4'
	],
	[
		'T5',
		'l/2 l/3 l/2',
		'A Z1 S1-2 H4 · B Z1 S3-5 H4 · C Z5 S1-2 H4',
		'A Z1 S1-2 H4 · B Z1 S3-4 H4 · C Z5 S1-4 H4',
		'A Z1 S1-2 H4 · B Z5 S1-2 H4 · C Z9 S1-2 H4'
	],
	[
		'T6',
		'l/4 s/2 s/2 s/2 s/2',
		'A Z1 S1-4 H4 · B Z1 S5-6 H1 · C Z2 S5-6 H1 · D Z3 S5-6 H1 · E Z4 S5-6 H1',
		'A Z1 S1-4 H4 · B Z5 S1-2 H1 · C Z5 S3-4 H1 · D Z6 S1-2 H1 · E Z6 S3-4 H1',
		'A Z1 S1-2 H4 · B Z5 S1-2 H1 · C Z6 S1-2 H1 · D Z7 S1-2 H1 · E Z8 S1-2 H1'
	],
	[
		'T7',
		'l/4 m/2 s/2 s/2',
		'A Z1 S1-4 H4 · B Z1 S5-6 H2 · C Z3 S5-6 H1 · D Z4 S5-6 H1',
		'A Z1 S1-4 H4 · B Z5 S1-2 H2 · C Z5 S3-4 H1 · D Z6 S3-4 H1',
		'A Z1 S1-2 H4 · B Z5 S1-2 H2 · C Z7 S1-2 H1 · D Z8 S1-2 H1'
	],
	[
		'T8',
		'l/4 m/3',
		'A Z1 S1-4 H4 · B Z5 S1-3 H2',
		'A Z1 S1-4 H4 · B Z5 S1-4 H2',
		'A Z1 S1-2 H4 · B Z5 S1-2 H2'
	],
	[
		'T9',
		'm/2 m/2 m/2',
		'A Z1 S1-2 H2 · B Z1 S3-4 H2 · C Z1 S5-6 H2',
		'A Z1 S1-2 H2 · B Z1 S3-4 H2 · C Z3 S1-4 H2',
		'A Z1 S1-2 H2 · B Z3 S1-2 H2 · C Z5 S1-2 H2'
	],
	[
		'T10',
		's/2 l/4 s/2',
		'A Z1 S1-2 H1 · B Z1 S3-6 H4 · C Z2 S1-2 H1',
		'A Z1 S1-4 H1 · B Z2 S1-4 H4 · C Z6 S1-4 H1',
		'A Z1 S1-2 H1 · B Z2 S1-2 H4 · C Z6 S1-2 H1'
	],
	[
		'T11',
		'l/2 l/2',
		'A Z1 S1-2 H4 · B Z1 S3-4 H4',
		'A Z1 S1-2 H4 · B Z1 S3-4 H4',
		'A Z1 S1-2 H4 · B Z5 S1-2 H4'
	],
	[
		'T12',
		'l/4 s/2',
		'A Z1 S1-4 H4 · B Z1 S5-6 H1',
		'A Z1 S1-4 H4 · B Z5 S1-4 H1',
		'A Z1 S1-2 H4 · B Z5 S1-2 H1'
	]
])('%s: %s', (_, items, onSix, onFour, onTwo) => {
	test('on six columns', () => {
		expect(arranged(items, 6)).toBe(onSix);
	});

	test('on four columns', () => {
		expect(arranged(items, 4)).toBe(onFour);
	});

	test('on two columns', () => {
		expect(arranged(items, 2)).toBe(onTwo);
	});
});

test('an empty dashboard has no placements', () => {
	expect(layout([], 6)).toEqual([]);
});

test('a single card starts at the top left', () => {
	expect(arranged('m/3', 6)).toBe('A Z1 S1-3 H2');
});

test('a card that fits its height grows to the bottom of its row', () => {
	expect(arranged('l/2 m*/2', 6)).toBe('A Z1 S1-2 H4 · B Z1 S3-4 H4');
});

test('the last card of a stack that fits its height takes the height the stack leaves', () => {
	expect(arranged('l/2 s/2 s*/2', 6)).toBe('A Z1 S1-2 H4 · B Z1 S3-4 H1 · C Z2 S3-4 H3');
	expect(arranged('l/2 s*/2 s/2', 6)).toBe('A Z1 S1-2 H4 · B Z1 S3-4 H3 · C Z4 S3-4 H1');
});

test('alone in its row, a card that fits its height keeps it', () => {
	expect(arranged('l/2 m*/2', 2)).toBe('A Z1 S1-2 H4 · B Z5 S1-2 H2');
});

test('beside a card taller than four rows, the cards fill its rows without a gap', () => {
	// On main, a hole of 4 × 4 fields would stay right of the tile.
	expect(arranged('8*/2 l/4 l/2 l/2', 6)).toBe(
		'A Z1 S1-2 H8 · B Z1 S3-6 H4 · C Z5 S3-4 H4 · D Z5 S5-6 H4'
	);
});

test('in an area, a card that fits its height takes the height left of the area', () => {
	expect(arranged('7*/2 l/4 m*/2 m/2 s/2', 6)).toBe(
		'A Z1 S1-2 H7 · B Z1 S3-6 H4 · C Z5 S3-4 H3 · D Z5 S5-6 H2 · E Z7 S5-6 H1'
	);
});

test('at the top of an area, a card that fits its height grows to the bottom of the tall card', () => {
	expect(arranged('7*/2 l/2 m*/2', 6)).toBe('A Z1 S1-2 H7 · B Z1 S3-4 H4 · C Z1 S5-6 H7');
});

test('below six columns, the cards beside a tall card stack as before', () => {
	expect(arranged('8*/2 l/2 l/2', 4)).toBe('A Z1 S1-2 H8 · B Z1 S3-4 H4 · C Z5 S3-4 H4');
	expect(arranged('8*/2 l/4 l/2', 4)).toBe('A Z1 S1-4 H8 · B Z9 S1-4 H4 · C Z13 S1-4 H4');
});

test.each([
	[1, '1/4'],
	[2, '2/4'],
	[3, '2/4'],
	[4, '4/4'],
	[7, '4/4']
])('a card %i rows high looks %s', (rows, height) => {
	expect(shownHeight(rows)).toBe(height);
});

test.each([
	[559, 16, 2],
	[560, 16, 4],
	[899, 16, 4],
	[900, 16, 6],
	[699, 20, 2],
	[700, 20, 4],
	[1124, 20, 4],
	[1125, 20, 6]
])('a content width of %i px at a font size of %i px has %i columns', (width, rem, columns) => {
	expect(columnsFor(width, rem)).toBe(columns);
});

test.each([
	[1076, 6, 16, 96],
	[1920, 6, 16, 125],
	[1200, 6, 16, 108],
	[800, 4, 16, 96],
	[1345, 6, 20, 120],
	[2400, 6, 20, 156],
	[1000, 4, 20, 120]
])(
	'on %i px and %i columns at a font size of %i px, rows are %i px high',
	(width, columns, rem, height) => {
		expect(rowHeightFor(width, columns, rem)).toBe(height);
	}
);

test('the gap between cards is 1 rem', () => {
	expect(gridGapFor(16)).toBe(16);
	expect(gridGapFor(20)).toBe(20);
});

// The free places the card at `from` goes into, with the cards as they are once it is dropped there
function gapNotation(items: string, from: number, columns: number) {
	return gapsOf(cards(items), from, placementsFor(columns), columns)
		.map(
			(gap) =>
				`Z${gap.row} S${gap.column}-${gap.column + gap.columnSpan - 1} H${gap.rowSpan}: ` +
				gap.items
					.map(
						({ fitHeight, height, width }) =>
							`${noted(heightOf, height)}${fitHeight ? '*' : ''}/${noted(widthOf, width)}`
					)
					.join(' ')
		)
		.join(' · ');
}

// The notation of a value in one of the tables above
const noted = (table: Record<string, string>, value: string) =>
	Object.keys(table).find((key) => table[key] === value);

test('a card dropped into a gap takes its size where the layout places it', () => {
	expect(gapNotation('l/2 s/2 l/2', 2, 6)).toBe('Z2 S3-4 H3: l/2 s/2 m/2');
	expect(arranged('l/2 s/2 m/2', 6)).toBe('A Z1 S1-2 H4 · B Z1 S3-4 H1 · C Z2 S3-4 H2');
});

test('a card dropped into the gap below itself grows by it', () => {
	expect(gapNotation('l/4 s/2', 1, 6)).toBe('Z2 S5-6 H3: l/4 l/2');
	expect(gapNotation('l/4 s*/2', 1, 6)).toBe('');
});

test('a card dropped into the gap at the end of its row grows by it', () => {
	expect(gapNotation('s/2', 0, 6)).toBe('Z1 S3-6 H1: s/full');
});

test('a card moves in the order of the cards to where it lands in the gap', () => {
	expect(gapNotation('s/4 l/3 s/3', 2, 6)).toBe(
		'Z1 S5-6 H1: s/4 s/2 l/3 · Z3 S4-6 H3: s/4 l/3 l/3'
	);
	// D joins the stack of C without moving.
	expect(gapNotation('l/2 l/2 s/2 l/full', 3, 6)).toBe('Z2 S5-6 H3: l/2 l/2 s/2 m/2');
});

test('a gap that the card would not land in is left out', () => {
	// A dropped below B would come after it and land beside it.
	expect(gapNotation('l/2 s/2', 0, 6)).toBe('');
});

test('on four columns, a width that looks the same is kept', () => {
	// The gap below A and B is 2 columns wide, like the 3 columns of D on four columns.
	expect(gapNotation('m/2 s/2 l/3 l/3', 3, 4)).toBe('Z4 S1-2 H1: m/2 s/2 l/3 s/3');
});

test('on two columns, there are no gaps', () => {
	expect(gapNotation('l/4 s/2', 1, 2)).toBe('');
});

// The heights the card at `index` can take, with their rows
const heights = (items: string, index: number) =>
	heightSteps(cards(items), index, placementsFor(6)).map(
		({ fitHeight, height, rowSpan }) => `${fitHeight ? 'fit' : noted(heightOf, height)} ${rowSpan}`
	);

test('the bottom of a row taller than the card is a height of its own, which fits the card', () => {
	expect(heights('6*/2 l/2', 1)).toEqual(['s 1', 'm 2', 'l 4', 'fit 6']);
	expect(heights('l/2 m/2', 1)).toEqual(['s 1', 'm 2', 'l 4']);
});

test('the bottom of a row at a fixed height is that height', () => {
	expect(heights('l/2 s/2', 1)).toEqual(['s 1', 'm 2', 'l 4']);
});

// The widths the card at `index` can take where the layout places it
const widths = (items: string, index: number, columns: number) =>
	widthSteps(cards(items)[index], placementsFor(columns)(cards(items))[index], columns).map(
		({ width }) => width
	);

test('on six columns, a card can take the widths that fit from its column, and full', () => {
	expect(widths('l/2', 0, 6)).toEqual(['2/6', '3/6', '4/6', '6/6']);
	expect(widths('l/3 l/2', 1, 6)).toEqual(['2/6', '3/6', '6/6']);
	expect(widths('l/4 l/2', 1, 6)).toEqual(['2/6', '6/6']);
});

test('on four columns, a card can be half or whole and keeps a width that looks the same', () => {
	expect(widths('l/2 l/2', 0, 4)).toEqual(['2/6', '6/6']);
	expect(widths('l/3 l/3', 0, 4)).toEqual(['3/6', '6/6']);
	expect(widths('l/4', 0, 4)).toEqual(['3/6', '4/6']);
	expect(widths('l/2 l/2', 1, 4)).toEqual(['2/6', '6/6']);
});

test('on four columns, a card that fills the end of its row keeps its width', () => {
	expect(widths('l/2 l/full', 0, 4)).toEqual(['2/6']);
	expect(widths('l/3 l/full', 0, 4)).toEqual(['3/6']);
});

test('on two columns, the width of a card cannot be dragged', () => {
	expect(widths('l/2', 0, 2)).toEqual([]);
});

// The edge of a card where the line shows, such as "right of B"
const insertion = (items: string, from: number, to: number, columns = 6) => {
	const found = insertionOf(cards(items), from, to, placementsFor(columns));
	return found && `${found.edge} of ${'ABCDE'[found.beside]}`;
};

test('a card moved along a row lands beside the card before it there', () => {
	expect(insertion('l/2 l/2 l/2', 0, 1)).toBe('right of B');
	expect(insertion('l/2 l/2 l/2', 0, 2)).toBe('right of C');
	expect(insertion('l/2 l/2 l/2', 2, 0)).toBe('left of A');
});

test('a card that fits a stack lands below or above the card it joins', () => {
	// A l, B m and C m stacked, D s
	expect(insertion('l/2 m/2 s/2 s/2', 3, 2)).toBe('bottom of B');
	expect(insertion('l/2 m/2 m/2 s/2', 3, 1)).toBe('top of B');
});

test('a card too tall for the stack lands beside it, not where it was dropped', () => {
	// D dropped before C, the lower card of the stack, stays right of the stack; C leaves it.
	expect(insertion('l/2 m/2 m/2 l/2', 3, 2)).toBe('right of B');
});

test('a card that starts a row lands below the card that takes the row above', () => {
	expect(insertion('l/full l/2 l/2', 2, 1)).toBe('bottom of A');
	expect(insertion('l/full l/2 l/2', 2, 0)).toBe('top of A');
});

test('on two columns, a card lands below or above another', () => {
	expect(insertion('l/2 l/2 l/2', 0, 1, 2)).toBe('bottom of B');
	expect(insertion('l/2 l/2 l/2', 2, 0, 2)).toBe('top of A');
});

test('the only card has nowhere to land', () => {
	expect(insertion('l/2', 0, 0)).toBeUndefined();
});

test('cards that take the whole row or are part of a stack have their neighbors above and below', () => {
	const stacked = (items: string, columns: number) =>
		cards(items).map((_, i) => isStacked(placementsFor(columns)(cards(items)), i, columns));
	expect(stacked('l/2 m/2 m/2 l/2', 6)).toEqual([false, true, true, false]);
	expect(stacked('l/full l/2', 6)).toEqual([true, false]);
	expect(stacked('l/2 l/2', 2)).toEqual([true, true]);
});
