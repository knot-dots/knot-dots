import type { IndicatorDashboardItem } from '$lib/models';

type Height = IndicatorDashboardItem['height'];

type Width = IndicatorDashboardItem['width'];

type Item = Pick<IndicatorDashboardItem, 'fitHeight' | 'height' | 'width'>;

// Where a card goes in the CSS grid, 1-based.
export type Placement = { column: number; columnSpan: number; row: number; rowSpan: number };

// The places of the given cards, in their order
type PlacementsFor<T> = (items: T[]) => Placement[];

// The grid is measured in rem, so that it grows with the font size a user has set. The functions
// below take the size of 1 rem in pixels and return pixels.

// The gap between cards, as in the CSS of the grid
export function gridGapFor(rem: number) {
	return rem;
}

const baseRowHeight = 6;

// Column width of six columns on 1076 px, the content width the design starts from, at 16 px
const referenceColumnWidth = 10.375;

const maxRowGrowth = 1.3;

export const rowsByHeight: Record<Height, number> = { '1/4': 1, '2/4': 2, '4/4': 4 };

const columnsByWidth: Record<Width, number> = { '2/6': 2, '3/6': 3, '4/6': 4, '6/6': 6 };

// The grid never has more than six columns, so a dashboard keeps its arrangement on large
// screens and only grows. With a larger font, it has fewer columns on the same width.
export function columnsFor(width: number, rem: number) {
	return width >= 56.25 * rem ? 6 : width >= 35 * rem ? 4 : 2;
}

// Rows grow with the columns on large screens, so cards keep their proportions, up to 1.3 times.
export function rowHeightFor(width: number, columns: number, rem: number) {
	if (columns < 6) {
		return Math.round(baseRowHeight * rem);
	}
	const columnWidth = (width - (columns - 1) * gridGapFor(rem)) / columns;
	const growth = Math.min(Math.max(columnWidth / (referenceColumnWidth * rem), 1), maxRowGrowth);
	return Math.round(baseRowHeight * rem * growth);
}

// On four columns, widths 2/6 and 3/6 take half the row, 4/6 and 6/6 the whole row. On two columns
// every card takes the whole row.
export function columnSpanOf(width: Width, columns: number) {
	if (columns >= 6) {
		return columnsByWidth[width];
	}
	if (columns >= 4) {
		return width === '2/6' || width === '3/6' ? 2 : 4;
	}
	return columns;
}

// A card as the layout sees it: the rows it takes, whether it fits the height of its row, and its
// width
export type Block = { fit: boolean; rows: number; width: Width };

export function blockOf({ fitHeight, height, width }: Item): Block {
	return { fit: fitHeight, rows: rowsByHeight[height], width };
}

// The look of a card that takes the given rows: one row small, two and three medium, four and more
// large
export function shownHeight(rowSpan: number): Height {
	return rowSpan >= 4 ? '4/4' : rowSpan >= 2 ? '2/4' : '1/4';
}

// The tallest row without areas. Rows up to it are arranged as they were before cards could fit
// the height of their row.
const tallestPlainRow = 4;

type Cell = { fit: boolean; rows: number; span: number };

// A place of a row: a card, cards of the same width stacked below each other, or an area of lower
// cards beside a taller one
type Place = {
	area?: { width: number };
	height: number;
	items: number[];
	span: number;
	stack: boolean;
};

type Options = {
	// Whether the lower cards beside a card taller than four rows form areas of their own
	areas: boolean;
	// Whether the last card of a row fills the columns left
	fill: boolean;
	// Rows by which the last row is taller, for an area lower than the row it is in
	grow: number;
	// The height of the area that is arranged, or 0 for the whole grid
	limit: number;
};

// Places the cards in rows in their order, without coordinates of their own: a card that does
// not fit into the row starts a new one, and nothing moves ahead, so the reading order stays the
// order of the items. A row is as high as its tallest card. Lower cards of the same width stack
// beside it. A card that fits its height grows to the bottom of its row, the last of a stack by
// the height the stack leaves. On fewer than six columns, the last card of a row fills the space
// left.
//
// On six columns, the lower cards beside a card taller than four rows form areas, each filled in
// its columns like a dashboard of its own until it is as high as the row. A card goes into the
// first area that takes it, and the last area of the row may grow into the columns left.
export function layout(blocks: Block[], columns: number): Placement[] {
	return arrange(
		blocks.map(({ fit, rows, width }) => ({ fit, rows, span: columnSpanOf(width, columns) })),
		columns,
		{ areas: columns >= 6, fill: columns < 6, grow: 0, limit: 0 }
	).placements;
}

function arrange(cells: Cell[], width: number, { areas, fill, grow, limit }: Options) {
	// The height left in the area for the row being arranged
	let remaining = 0;
	const heightOf = (i: number) => cells[i].rows;
	// A card that fits its height and starts a place in an area counts with the height left there,
	// so that lower cards of the same width stack beside it.
	const packedOf = (i: number) =>
		cells[i].fit && remaining > cells[i].rows ? remaining : cells[i].rows;
	const spanOf = (i: number) => cells[i].span;
	const placements: Placement[] = new Array(cells.length);
	const candidates = () =>
		[...new Set([...cells.map((_, i) => packedOf(i)), 4, 2, 1])].sort((a, b) => b - a);
	const arrangeArea = (items: number[], areaWidth: number, areaGrow: number, areaLimit: number) =>
		arrange(
			items.map((i) => cells[i]),
			areaWidth,
			{ areas, fill: false, grow: areaGrow, limit: areaLimit }
		);
	const extentOf = ({ placements }: { placements: Placement[] }) =>
		Math.max(...placements.map(({ column, columnSpan }) => column + columnSpan - 1));

	function pack(start: number, rowHeight: number) {
		const places: Place[] = [];
		let used = 0;
		let end = start;
		while (end < cells.length) {
			const height = heightOf(end);
			const packed = packedOf(end);
			const span = spanOf(end);
			const full = span >= width;
			const stack = full
				? undefined
				: places.find(
						(place) =>
							place.stack &&
							place.span === span &&
							height < rowHeight &&
							place.height + height <= rowHeight
					);
			if (stack) {
				stack.items.push(end);
				stack.height += height;
				end++;
				continue;
			}
			if ((used + span > width || full) && places.length > 0) {
				break;
			}
			places.push({ items: [end], height: packed, span, stack: packed < rowHeight && !full });
			used += span;
			end++;
			if (full) {
				break;
			}
		}
		return { end, places };
	}

	// A row with a card taller than four rows: lower cards go into the first area that still takes
	// them, and the last area of the row may grow into the columns left.
	function packTall(start: number, rowHeight: number) {
		const places: Place[] = [];
		let used = 0;
		let end = start;
		while (end < cells.length) {
			const height = packedOf(end);
			const span = spanOf(end);
			const full = span >= width;
			if (height >= rowHeight) {
				if ((used + span > width || full) && places.length > 0) {
					break;
				}
				places.push({ items: [end], height, span, stack: false });
				used += span;
				end++;
				if (full) {
					break;
				}
				continue;
			}
			let taken = false;
			for (const place of places) {
				if (!place.area) {
					continue;
				}
				const room = place === places.at(-1) ? width - used : 0;
				const areaWidth = place.span + room;
				if (span > areaWidth) {
					continue;
				}
				const items = [...place.items, end];
				const result = arrangeArea(items, areaWidth, 0, rowHeight);
				if (result.rows > rowHeight) {
					continue;
				}
				const extent = Math.max(place.span, extentOf(result));
				used += extent - place.span;
				Object.assign(place, {
					area: { width: areaWidth },
					height: result.rows,
					items,
					span: extent
				});
				taken = true;
				break;
			}
			if (!taken) {
				const areaWidth = width - used;
				if (areaWidth <= 0 || span > areaWidth) {
					break;
				}
				const result = arrangeArea([end], areaWidth, 0, rowHeight);
				const extent = extentOf(result);
				places.push({
					area: { width: areaWidth },
					height: result.rows,
					items: [end],
					span: extent,
					stack: false
				});
				used += extent;
			}
			end++;
		}
		return { end, places };
	}

	const tallestOf = ({ places }: { places: Place[] }) =>
		Math.max(
			...places.flatMap(({ items }) =>
				items.map((i) => (items.length === 1 ? packedOf(i) : heightOf(i)))
			)
		);

	const packFor = (start: number, rowHeight: number) =>
		areas && rowHeight > tallestPlainRow ? packTall(start, rowHeight) : pack(start, rowHeight);

	let top = 1;
	let start = 0;
	while (start < cells.length) {
		remaining = limit ? limit - (top - 1) : 0;
		// The first height at which the row holds a card that high
		let rowHeight = 0;
		let row: ReturnType<typeof pack> | undefined;
		for (const candidate of candidates()) {
			const tried = packFor(start, candidate);
			if (tried.places.length > 0 && tallestOf(tried) === candidate) {
				rowHeight = candidate;
				row = tried;
				break;
			}
		}
		if (!row) {
			rowHeight = tallestOf(pack(start, packedOf(start)));
			row = pack(start, rowHeight);
			// A row that takes a taller card becomes as high as it, so that no cards overlap.
			while (tallestOf(row) > rowHeight) {
				rowHeight = tallestOf(row);
				row = pack(start, rowHeight);
			}
		}

		const height = rowHeight + (row.end >= cells.length ? grow : 0);
		const spans = row.places.map(({ span }) => span);
		const rest = width - spans.reduce((sum, span) => sum + span, 0);
		if (fill && rest > 0) {
			spans[spans.length - 1] += rest;
		}

		let column = 1;
		row.places.forEach((place, k) => {
			if (place.area) {
				// Where the area is lower than the row, the cards of its last row that fit their
				// height grow.
				const area = arrangeArea(place.items, place.area.width, height - place.height, height);
				area.placements.forEach((placement, n) => {
					placements[place.items[n]] = {
						...placement,
						column: column + placement.column - 1,
						row: top + placement.row - 1
					};
				});
			} else {
				// The last card of a stack that fits its height takes the height the stack leaves.
				const spare = height - place.items.reduce((sum, i) => sum + heightOf(i), 0);
				const grower = spare > 0 ? place.items.findLast((i) => cells[i].fit) : undefined;
				let offset = 0;
				for (const i of place.items) {
					const rowSpan = heightOf(i) + (i === grower ? spare : 0);
					placements[i] = { column, columnSpan: spans[k], row: top + offset, rowSpan };
					offset += rowSpan;
				}
			}
			column += spans[k];
		});

		top += height;
		start = row.end;
	}

	return { placements, rows: top - 1 };
}

// The free fields of the grid as rectangles, taken from the top left, row by row
function freeRects(placements: Placement[], columns: number): Placement[] {
	const rows = Math.max(0, ...placements.map(({ row, rowSpan }) => row + rowSpan - 1));
	const taken = Array.from({ length: rows + 2 }, () => new Array<boolean>(columns + 2).fill(false));
	const take = ({ column, columnSpan, row, rowSpan }: Placement) => {
		for (let r = row; r < row + rowSpan; r++) {
			for (let c = column; c < column + columnSpan; c++) {
				taken[r][c] = true;
			}
		}
	};
	placements.forEach(take);
	const rects: Placement[] = [];
	for (let row = 1; row <= rows; row++) {
		for (let column = 1; column <= columns; column++) {
			if (taken[row][column]) {
				continue;
			}
			let columnSpan = 1;
			while (column + columnSpan <= columns && !taken[row][column + columnSpan]) {
				columnSpan++;
			}
			let rowSpan = 1;
			while (
				row + rowSpan <= rows &&
				taken[row + rowSpan].slice(column, column + columnSpan).every((field) => !field)
			) {
				rowSpan++;
			}
			const rect = { column, columnSpan, row, rowSpan };
			take(rect);
			rects.push(rect);
		}
	}
	return rects;
}

// The width setting that takes the given number of columns
function widthFor(columnSpan: number, columns: number): Width {
	if (columns >= 6) {
		return columnSpan >= 6 ? '6/6' : columnSpan >= 4 ? '4/6' : columnSpan >= 3 ? '3/6' : '2/6';
	}
	return columnSpan >= 4 ? '6/6' : '3/6';
}

// A free place of the grid that the dragged card goes into, with the cards as they are once it is
// dropped there, and the position of the card among them
export type Gap<T> = Placement & { items: T[]; position: number };

// The free places of the grid that the card at `from` lands in when it is dropped there, two
// columns wide at least. A free place right below or beside the card makes it grow by it. Else the
// card takes the height and width of the place and moves in the order of the cards to where the
// layout places it there, as close to where it was as possible. A width that looks the same at
// this number of columns, such as 2 and 3 columns on four, stays as it was. A free place where the
// card would not land is left out.
export function gapsOf<T extends Item>(
	items: T[],
	from: number,
	placementsFor: PlacementsFor<T>,
	columns: number
): Gap<T>[] {
	const placements = placementsFor(items);
	const item = items[from];
	const own = placements[from];
	const rest = items.toSpliced(from, 1);
	// The positions to try, from the nearest
	const order = items.map((_, to) => to).sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
	const gaps: Gap<T>[] = [];

	for (const rect of freeRects(placements, columns)) {
		if (rect.columnSpan < Math.min(2, columns)) {
			continue;
		}

		const below =
			rect.column === own.column &&
			rect.columnSpan === own.columnSpan &&
			rect.row === own.row + own.rowSpan;
		const beside =
			rect.row === own.row &&
			rect.rowSpan === own.rowSpan &&
			rect.column === own.column + own.columnSpan;
		if (below || beside) {
			const grown = items.with(
				from,
				below
					? { ...item, fitHeight: false, height: shownHeight(own.rowSpan + rect.rowSpan) }
					: { ...item, width: widthFor(own.columnSpan + rect.columnSpan, columns) }
			);
			const landed = placementsFor(grown)[from];
			if (
				landed.row === own.row &&
				landed.column === own.column &&
				landed.row + landed.rowSpan > rect.row &&
				landed.column + landed.columnSpan > rect.column
			) {
				gaps.push({ ...rect, items: grown, position: from });
				continue;
			}
		}

		const width =
			columnSpanOf(item.width, columns) === rect.columnSpan
				? item.width
				: widthFor(rect.columnSpan, columns);
		const moved = { ...item, height: shownHeight(rect.rowSpan), width };
		for (const to of order) {
			const moving = rest.toSpliced(to, 0, moved);
			const landed = placementsFor(moving)[to];
			if (
				landed.column === rect.column &&
				landed.row === rect.row &&
				landed.columnSpan <= rect.columnSpan
			) {
				gaps.push({ ...rect, items: moving, position: to });
				break;
			}
		}
	}

	return gaps;
}

// The widths a card can take by dragging its right edge, one for each look: on six columns
// those that fit from its column, and 6/6; on four columns half and whole, keeping the width it
// has where it looks the same; on two columns none, since every card takes the whole row. A card
// that fills the end of its row looks whole whatever its width.
export function widthSteps(
	item: Pick<Item, 'width'>,
	{ column, columnSpan }: Pick<Placement, 'column' | 'columnSpan'>,
	columns: number
) {
	if (columns < 4) {
		return [];
	}
	if (columns < 6) {
		const half = columnSpanOf(item.width, columns) === 2 ? item.width : '3/6';
		const whole = columnSpan === columns ? item.width : '6/6';
		return [
			...(half !== whole && column + 1 <= columns ? [{ columnSpan: 2, width: half }] : []),
			{ columnSpan: columns, width: whole }
		];
	}
	return (['2/6', '3/6', '4/6', '6/6'] as const)
		.map((width) => ({ columnSpan: columnSpanOf(width, columns), width }))
		.filter(({ columnSpan, width }) => width === '6/6' || column + columnSpan - 1 <= columns);
}

export type HeightStep = Pick<Item, 'fitHeight' | 'height'> & { rowSpan: number };

// The heights a card can take by dragging its bottom edge: the fixed heights, and the bottom of its
// row where a card beside it is taller, which is what fitting the height does. A bottom at a fixed
// height is that height.
export function heightSteps<T extends Item>(
	items: T[],
	index: number,
	placementsFor: PlacementsFor<T>
): HeightStep[] {
	const item = items[index];
	const steps = (Object.keys(rowsByHeight) as Height[]).map((height) => ({
		fitHeight: false,
		height,
		rowSpan: rowsByHeight[height]
	}));
	const { rowSpan } = placementsFor(items.with(index, { ...item, fitHeight: true }))[index];
	if (rowSpan > rowsByHeight[item.height] && !steps.some((step) => step.rowSpan === rowSpan)) {
		steps.push({ fitHeight: true, height: item.height, rowSpan });
	}
	return steps.sort((a, b) => a.rowSpan - b.rowSpan);
}

// Where a line shows that a dragged card will land: at an edge of one of the cards shown
export type Insertion = { beside: number; edge: 'bottom' | 'left' | 'right' | 'top' };

// The place the card at `from` takes when it moves to `to`, told by a card next to it there: the
// card it lands below or above in a stack or a row of its own, else the card it lands beside.
// The layout decides, not the card the pointer is over, since a card that does not fit a stack
// lands beside it.
export function insertionOf<T>(
	items: T[],
	from: number,
	to: number,
	placementsFor: PlacementsFor<T>
): Insertion | undefined {
	const rest = items.map((_, i) => i).toSpliced(from, 1);
	const placements = placementsFor(rest.toSpliced(to, 0, from).map((i) => items[i]));
	const landing = placements[to];
	const before = to > 0 ? { index: rest[to - 1], ...placements[to - 1] } : undefined;
	const after = to < rest.length ? { index: rest[to], ...placements[to + 1] } : undefined;
	const beside = (a: Placement, b: Placement) =>
		a.column + a.columnSpan === b.column && a.row < b.row + b.rowSpan && b.row < a.row + a.rowSpan;

	if (before && before.column === landing.column && before.row + before.rowSpan === landing.row) {
		return { beside: before.index, edge: 'bottom' };
	}
	if (after && after.column === landing.column && landing.row + landing.rowSpan === after.row) {
		return { beside: after.index, edge: 'top' };
	}
	if (before && beside(before, landing)) {
		return { beside: before.index, edge: 'right' };
	}
	if (after && beside(landing, after)) {
		return { beside: after.index, edge: 'left' };
	}
	return before
		? { beside: before.index, edge: 'right' }
		: after
			? { beside: after.index, edge: 'left' }
			: undefined;
}

// Whether the cards before and after the one at `index` are above and below it rather than
// beside it: it takes the whole row, or it is part of a stack.
export function isStacked(placements: Placement[], index: number, columns: number) {
	const { column, columnSpan, row, rowSpan } = placements[index];
	if (columnSpan >= columns) {
		return true;
	}
	return [placements[index - 1], placements[index + 1]].some(
		(other) =>
			other &&
			other.column === column &&
			other.columnSpan === columnSpan &&
			(other.row + other.rowSpan === row || row + rowSpan === other.row)
	);
}
