<script lang="ts">
	import { IsInViewport, resource } from 'runed';
	import { tick } from 'svelte';
	import { _ } from 'svelte-i18n';
	import ChartMixed from '~icons/knotdots/chart-mixed';
	import Plus from '~icons/knotdots/plus';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import createIndicatorCards from '$lib/client/createIndicatorCards';
	import createIndicatorList from '$lib/client/createIndicatorList';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import requestSubmit from '$lib/client/requestSubmit';
	import requestSubmitElement from '$lib/client/requestSubmitElement';
	import createComparisonData from '$lib/client/createComparisonData.svelte';
	import saveContainer from '$lib/client/saveContainer';
	import AutoresizingTextarea from '$lib/components/AutoresizingTextarea.svelte';
	import ContainerSettingsDropdown from '$lib/components/ContainerSettingsDropdown.svelte';
	import IndicatorDashboardCard from '$lib/components/IndicatorDashboardCard.svelte';
	import IndicatorDashboardCardMenu from '$lib/components/IndicatorDashboardCardMenu.svelte';
	import IndicatorDashboardListCard from '$lib/components/IndicatorDashboardListCard.svelte';
	import IndicatorDashboardResize, {
		type Rect,
		type Resizing
	} from '$lib/components/IndicatorDashboardResize.svelte';
	import IndicatorPicker from '$lib/components/IndicatorPicker.svelte';
	import {
		type CardData,
		cardData,
		comparesWith,
		numberSizeOf,
		shownSeries,
		shownView
	} from '$lib/indicatorDashboardCard';
	import {
		type Block,
		blockOf,
		columnSpanOf,
		columnsFor,
		type Gap,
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
	import { combinedCardData, listViewOf, tileRowsOf } from '$lib/indicatorDashboardList';
	import { tableRowsOf } from '$lib/indicatorDashboardTable';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import {
		type AnyPayload,
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorCardPayload,
		type IndicatorDashboardItem,
		type IndicatorDashboardPayload,
		type IndicatorListPayload,
		type IndicatorPayload,
		indicatorDashboardItemFor,
		indicatorDashboardViews,
		indicatorDashboardWidths,
		indicatorsOf,
		isActualDataContainer,
		isEffectContainer,
		isBinaryIndicatorContainer,
		isIndicatorCardContainer,
		isIndicatorContainer,
		isIndicatorListContainer,
		isObjectiveContainer,
		payloadTypes,
		predicates
	} from '$lib/models';
	import { overlayURL } from '$lib/overlays';
	import { ability, lastUpdatedContainers, mayCreateContainer } from '$lib/stores';

	interface Props {
		container: Container<IndicatorDashboardPayload>;
		editable?: boolean;
		heading: 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
		parentContainer: Container<AnyPayload>;
		relatedContainers: Container<AnyPayload>[];
	}

	let {
		container = $bindable(),
		editable = false,
		heading,
		parentContainer = $bindable(),
		relatedContainers = $bindable()
	}: Props = $props();

	const idForTitle = crypto.randomUUID();

	let dialog = $state<HTMLDialogElement>();

	let indicatorsDialog = $state<HTMLDialogElement>();

	// The card whose indicators are being chosen, with its title for the announcement
	let choosing = $state<{
		object: Container<IndicatorCardPayload> | Container<IndicatorListPayload>;
		title: string;
	}>();

	const overlayLoader = getOverlayLoaderContext();

	const inOverlay = hasOverlayContext();

	// The replaced card stays until the data of the new card is loaded, so the cards around it do
	// not move in between. The new card then gets the focus.
	let replaced = $state<{ by: string; object: string }>();

	let mayUpdate = $derived(editable && $ability.can('update', container));

	// Adding indicators creates cards or lists, objects of their own.
	let mayAdd = $derived(
		mayUpdate && $mayCreateContainer(payloadTypes.enum.indicator_card, container)
	);

	let header = $state<HTMLElement>();

	const inViewport = new IsInViewport(() => header);

	let inViewportOnce = $state(false);

	$effect(() => {
		if (inViewport.current) {
			inViewportOnce = true;
		}
	});

	// A string compares by value, so replacing the container with an equal copy, as dragging the
	// section does, fetches nothing again. Neither does changing how a card shows, nor moving it,
	// since the key is sorted.
	let itemKey = $derived(
		container.payload.item
			.map(({ object }) => object)
			.toSorted()
			.join()
	);

	const itemsResource = resource(
		[() => container.guid, () => itemKey, () => inViewportOnce],
		async ([guid, itemKey, inViewportOnce], _, { signal }) => {
			if (!inViewportOnce) {
				return undefined;
			}

			if (itemKey === '') {
				return [];
			}

			const containers = await fetchRelatedContainers(
				guid,
				{
					organization: [container.organization],
					organizationalUnit: container.organizational_unit ? [container.organizational_unit] : []
				},
				'alpha',
				{ signal }
			);
			const indicators = containers.filter(isAnyIndicator);
			const related = containers.filter(
				(c) => !isAnyIndicator(c) && !isIndicatorCardContainer(c) && !isIndicatorListContainer(c)
			);

			// A card shows its indicator, a list those of its indicators the user may read, in its
			// order. Without any of them the card is left out.
			return containers.flatMap((object) => {
				if (!isIndicatorCardContainer(object) && !isIndicatorListContainer(object)) {
					return [];
				}
				const shown = indicatorsOf(object).flatMap((guid) => {
					const indicator = indicators.find((c) => c.guid === guid);
					return indicator ? [{ indicator, related: relatedTo(indicator.guid, related) }] : [];
				});
				return shown.length > 0 ? [{ indicators: shown, object }] : [];
			});
		},
		{ lazy: true }
	);

	// A card or a list saved elsewhere on the page, such as a list renamed in the overlay, loads
	// again, with the indicators it shows now.
	$effect(() => {
		if (
			!itemsResource.loading &&
			itemsResource.current?.some(
				({ object }) => ($lastUpdatedContainers.get(object.guid)?.revision ?? 0) > object.revision
			)
		) {
			itemsResource.refetch();
		}
	});

	function isAnyIndicator(
		c: Container
	): c is Container<BinaryIndicatorPayload> | Container<IndicatorPayload> {
		return isIndicatorContainer(c) || isBinaryIndicatorContainer(c);
	}

	// Keeps what belongs to the given indicator: its actual data, its objectives and effects, and
	// everything else, such as the goals and measures these are part of.
	function relatedTo(guid: string, containers: Container[]) {
		return containers.filter((c) => {
			if (isActualDataContainer(c)) {
				return c.payload.indicator === guid;
			}
			if (isEffectContainer(c) || isObjectiveContainer(c)) {
				return c.relation.some(
					({ object, predicate }) =>
						object === guid &&
						(predicate === predicates.enum['is-measured-by'] ||
							predicate === predicates.enum['is-objective-for'])
				);
			}
			return true;
		});
	}

	// What each indicator of a card shows, computed once for the data loaded rather than on every
	// change of a card
	let cards = $derived(
		new Map(
			itemsResource.current?.map(({ indicators, object }) => [
				object.guid,
				indicators.map(({ indicator, related }) => cardData(indicator, related))
			])
		)
	);

	// Preserve the order of the selection. Cards that are gone are left out, so they leave no space
	// in the grid. Each item knows its index in the payload, where changes go. A list offers what
	// any of its indicators has data for.
	let items = $derived(
		container.payload.item.flatMap((item, index) => {
			const loaded =
				loadedFor(item.object) ??
				(replaced?.by === item.object ? loadedFor(replaced.object) : undefined);
			const indicatorCards = loaded && cards.get(loaded.object.guid);
			if (!loaded || !indicatorCards) {
				return [];
			}
			const { indicators, object } = loaded;
			return [
				{
					card: isIndicatorListContainer(object)
						? combinedCardData(indicatorCards)
						: indicatorCards[0],
					indicatorCards,
					index,
					indicator: indicators[0].indicator,
					indicators,
					item,
					object,
					related: indicators[0].related,
					title: isIndicatorListContainer(object)
						? object.payload.title
						: indicators[0].indicator.payload.title
				}
			];
		})
	);

	// The indicators the cards show, which the pickers note, and the lists, which a dashboard
	// shows once
	let shownIndicators = $derived([
		...new Set(items.flatMap(({ indicators }) => indicators.map(({ indicator }) => indicator.guid)))
	]);

	let shownLists = $derived(
		items.flatMap(({ object }) => (isIndicatorListContainer(object) ? [object.guid] : []))
	);

	// The indicators a list shows, which decide the height of its tile or table
	let listLengths = $derived(
		new Map(
			items.flatMap(({ indicators, object }) =>
				isIndicatorListContainer(object) ? [[object.guid, indicators.length] as const] : []
			)
		)
	);

	// Large line charts of nothing but actual values compare them with the municipalities chosen,
	// as custom collections do. The key changes only with the indicators.
	let comparedKey = $derived(
		items
			.filter(
				({ card, item, object }, k) =>
					isIndicatorCardContainer(object) &&
					shownView(item.view, card) === 'chart' &&
					comparesWith(card, shownHeight(placements[k].rowSpan), item.series)
			)
			.map(({ indicator }) => indicator.guid)
			.toSorted()
			.join()
	);

	const comparisonData = createComparisonData({
		enabled: () => inViewportOnce,
		indicatorGuids: () => (comparedKey === '' ? [] : comparedKey.split(','))
	});

	function loadedFor(guid: string) {
		return itemsResource.current?.find(({ object }) => object.guid === guid);
	}

	$effect(() => {
		if (!replaced) {
			return;
		}
		const position = items.findIndex(({ object }) => object.guid === replaced?.by);
		if (position >= 0) {
			grid?.children[position]?.querySelector('a')?.focus();
			replaced = undefined;
		}
	});

	let grid = $state<HTMLElement>();

	let emptyCatalogButton = $state<HTMLButtonElement>();

	// Read out by screen readers whenever a card changes
	let announcement = $state('');

	// Changes go into the payload; the form of the section saves them, like it saves the title, so
	// that the two never save the same revision at once.
	function save(item: IndicatorDashboardItem[], source: Event | HTMLElement) {
		container.payload.item = item;
		if (source instanceof Event) {
			requestSubmit(source);
		} else {
			requestSubmitElement(source);
		}
	}

	// Names a width as the menu does, whatever the number of columns shown
	function widthText(width: IndicatorDashboardItem['width']) {
		return $_(`indicator_dashboard.width_name.${width}`);
	}

	function describe(
		title: string,
		{ fitHeight, height, series, view, width }: IndicatorDashboardItem
	) {
		return $_('indicator_dashboard.announce.settings', {
			values: {
				series: series.map((s) => $_(`indicator_dashboard.series.${s}`)).join(', '),
				height: $_(`indicator_dashboard.height.${fitHeight ? 'fit' : height}`),
				title,
				view: $_(`indicator_dashboard.view.${view}`),
				width: widthText(width)
			}
		});
	}

	// Writes the cards shown, in a new order or with new settings, into their places in the
	// payload; indicators that are not shown keep theirs.
	function saveShown(shown: IndicatorDashboardItem[], source: Event | HTMLElement) {
		const item = [...container.payload.item];
		items.forEach(({ index }, k) => {
			item[index] = shown[k];
		});
		save(item, source);
	}

	async function focusCard(position: number) {
		await tick();
		(grid?.children[position] as HTMLElement | undefined)?.focus();
	}

	function change(
		position: number,
		title: string,
		card: CardData,
		patch: Partial<IndicatorDashboardItem>,
		source: Event | HTMLElement
	) {
		const changed = { ...items[position].item, ...patch };
		const shown = items.map(({ item }, k) => (k === position ? changed : item));
		saveShown(shown, source);
		// A card that starts to fit its height says how high it is then.
		if (patch.fitHeight && !items[position].item.fitHeight) {
			announcement = $_('indicator_dashboard.announce.height_fit', {
				values: { rows: placementsFor(shown)[position].rowSpan, title }
			});
			return;
		}
		// Says what the card shows, rather than settings it cannot show. A list is as high as its
		// rows need.
		const list = isIndicatorListContainer(items[position].object);
		announcement = describe(title, {
			...changed,
			fitHeight: list || changed.fitHeight,
			series: shownSeries(changed.series, card),
			view: list ? listViewOf(changed.view) : shownView(changed.view, card)
		});
	}

	// Swaps the card with the one before or after it among the cards shown.
	async function move(position: number, title: string, offset: -1 | 1, event: Event) {
		const neighbor = items[position + offset];
		if (!neighbor) {
			return;
		}
		const index = items[position].index;
		const item = [...container.payload.item];
		[item[index], item[neighbor.index]] = [item[neighbor.index], item[index]];
		// Moving the card in the DOM takes the focus away from it.
		const focused = document.activeElement;
		save(item, event);
		announcement = $_(
			offset < 0
				? 'indicator_dashboard.announce.moved_forward'
				: 'indicator_dashboard.announce.moved_back',
			{ values: { count: items.length, position: position + offset + 1, title } }
		);
		await tick();
		if (focused instanceof HTMLElement && focused.isConnected) {
			focused.focus();
		}
	}

	async function remove(position: number, title: string, event: Event) {
		save(container.payload.item.toSpliced(items[position].index, 1), event);
		announcement = $_('indicator_dashboard.announce.removed', { values: { title } });
		await tick();
		// The focus goes to the card that takes the place of the removed one, or to the section when
		// no card is left.
		const next = grid?.children[Math.min(position, items.length - 1)];
		(
			next?.querySelector('a') ??
			emptyCatalogButton ??
			document.getElementById(idForTitle)
		)?.focus();
	}

	function moveWithKeyboard(position: number, title: string) {
		return (event: KeyboardEvent) => {
			if (!mayUpdate || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
				return;
			}
			const offset =
				event.key === 'ArrowLeft' || event.key === 'ArrowUp'
					? -1
					: event.key === 'ArrowRight' || event.key === 'ArrowDown'
						? 1
						: undefined;
			if (offset) {
				// Alt + ArrowLeft would otherwise go back in the history.
				event.preventDefault();
				void move(position, title, offset, event);
			}
		};
	}

	// While a card is dragged: where it is, and the gaps of the grid when the dragging started, with
	// the card still in its place. The cards do not move until it is dropped.
	let dragged = $state<{ gaps: Gap<IndicatorDashboardItem>[]; position: number }>();

	// Where the dragged card would go: before or after a card, or into a gap
	let dropTarget = $state<{ after: boolean; position: number } | { gap: number }>();

	let dragFrame: number | undefined;

	// A control on a card, such as the year slider, keeps the pointer for itself. Dragging starts
	// at the card, so the control is known only from the press before.
	let pressedControl = false;

	function startDragging(position: number) {
		return (event: DragEvent) => {
			if (!mayUpdate || pressedControl || (event.target as Element).closest('.dropdown, .handle')) {
				event.preventDefault();
				return;
			}
			// The sections around are sortable with svelte-dnd-action, which cancels any native
			// dragging that reaches them.
			event.stopPropagation();
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = 'move';
				event.dataTransfer.setData('text/plain', items[position].object.guid);
			}
			const gaps = gapsOf(
				items.map(({ item }) => item),
				position,
				placementsFor,
				columns
			);
			// After the browser has taken the image of the card it drags
			dragFrame = requestAnimationFrame(() => {
				dragged = { gaps, position };
			});
		};
	}

	function stopDragging() {
		if (dragFrame !== undefined) {
			cancelAnimationFrame(dragFrame);
			dragFrame = undefined;
		}
		dragged = undefined;
		dropTarget = undefined;
	}

	function dragOverCard(position: number) {
		return (event: DragEvent) => {
			if (!dragged) {
				return;
			}
			event.preventDefault();
			const { height, left, top, width } = (
				event.currentTarget as HTMLElement
			).getBoundingClientRect();
			// Where the cards are below each other, the upper and the lower half decide.
			const after = isStacked(placements, position, columns)
				? event.clientY > top + height / 2
				: event.clientX > left + width / 2;
			dropTarget = position === dragged.position ? undefined : { after, position };
		};
	}

	// The position the card at `from` takes when it is dropped before or after another
	function positionFor(from: number, target: { after: boolean; position: number }) {
		const to = target.position + (target.after ? 1 : 0);
		return from < to ? to - 1 : to;
	}

	function dropOnCard(event: DragEvent) {
		if (!dragged || !dropTarget || !('position' in dropTarget)) {
			return;
		}
		event.preventDefault();
		const from = dragged.position;
		const to = positionFor(from, dropTarget);
		stopDragging();
		if (to === from) {
			return;
		}
		const shown = items.map(({ item }) => item);
		const [card] = shown.splice(from, 1);
		shown.splice(to, 0, card);
		const title = items[from].title;
		saveShown(shown, event);
		announcement = $_(
			to < from
				? 'indicator_dashboard.announce.moved_forward'
				: 'indicator_dashboard.announce.moved_back',
			{ values: { count: items.length, position: to + 1, title } }
		);
		void focusCard(to);
	}

	// The card takes the place, height and width the gap has for it.
	function dropIntoGapAt(gap: Gap<IndicatorDashboardItem>, event: DragEvent) {
		if (!dragged) {
			return;
		}
		event.preventDefault();
		const title = items[dragged.position].title;
		stopDragging();
		const { items: shown, position: to } = gap;
		saveShown(shown, event);
		announcement = $_('indicator_dashboard.announce.filled_gap', {
			values: {
				height: $_(`indicator_dashboard.height.${shown[to].fitHeight ? 'fit' : shown[to].height}`),
				title,
				width: widthText(shown[to].width)
			}
		});
		void focusCard(to);
	}

	let gridWidth = $state(0);

	// The size of 1 rem in pixels, which the grid is measured in, from a box 1 rem wide, so that the
	// grid follows a change of the font size. Before it is measured, as on the server, it is the
	// default size.
	let remBox = $state<DOMRectReadOnly>();

	let rem = $derived(remBox?.width || 16);

	let columns = $derived(columnsFor(gridWidth, rem));

	let rowHeight = $derived(rowHeightFor(gridWidth, columns, rem));

	let gridGap = $derived(gridGapFor(rem));

	let columnWidth = $derived((gridWidth - (columns - 1) * gridGap) / columns);

	const extent = (count: number, unit: number) => count * unit + (count - 1) * gridGap;

	// Where the cards go on the columns shown
	function placementsFor(shown: IndicatorDashboardItem[]) {
		return layout(shown.map(blockFor), columns);
	}

	// A list is as high as its rows need. A tile fits the height of its row, the rows of a table
	// are all it shows.
	function blockFor(item: IndicatorDashboardItem): Block {
		const length = listLengths.get(item.object);
		if (length === undefined) {
			return blockOf(item);
		}
		return listViewOf(item.view) === indicatorDashboardViews.enum.table
			? { fit: false, rows: tableRowsOf(length), width: item.width }
			: {
					fit: true,
					rows: tileRowsOf(length - (item.showLead ? 1 : 0), columnSpanOf(item.width, columns)),
					width: item.width
				};
	}

	// Where a placement is in the grid, in pixels
	function rectOf({ column, columnSpan, row, rowSpan }: Placement): Rect {
		return {
			height: extent(rowSpan, rowHeight),
			left: (column - 1) * (columnWidth + gridGap),
			top: (row - 1) * (rowHeight + gridGap),
			width: extent(columnSpan, columnWidth)
		};
	}

	// While a card is resized with a handle: its card, and the height and width it snaps to.
	// Nothing changes until the handle is released.
	let resizing = $state<Resizing & { position: number }>();

	let stopResizing: (() => void) | undefined;

	$effect(() => () => stopResizing?.());

	function startResizing(position: number, axis: Resizing['axis']) {
		return (event: PointerEvent) => {
			if (!mayUpdate || event.button !== 0) {
				return;
			}
			// No dragging of the card, no selecting of text
			event.preventDefault();
			event.stopPropagation();

			const { item } = items[position];
			const shown = items.map(({ item }) => item);
			const placement = placements[position];
			const rect = rectOf(placement);
			const start = { x: event.clientX, y: event.clientY };
			// Where the right and the bottom edge snap to
			const widthStops =
				axis === 'height'
					? []
					: widthSteps(item, placement, columns).map(({ columnSpan, width }) => ({
							width,
							x: columnSpan >= columns ? gridWidth : rect.left + extent(columnSpan, columnWidth)
						}));
			const heightStops =
				axis === 'width'
					? []
					: heightSteps(shown, position, placementsFor).map((step) => ({
							...step,
							y: rect.top + extent(step.rowSpan, rowHeight)
						}));
			resizing = {
				atMax: { height: false, width: false },
				axis,
				fitHeight: item.fitHeight,
				height: item.height,
				pointer: start,
				position,
				rows: placement.rowSpan,
				width: item.width
			};

			const nearest = <T,>(stops: T[], at: (stop: T) => number, to: number) =>
				stops.reduce((best, stop) =>
					Math.abs(at(stop) - to) < Math.abs(at(best) - to) ? stop : best
				);

			const move = (event: PointerEvent) => {
				if (!resizing) {
					return;
				}
				const right = rect.left + rect.width + event.clientX - start.x;
				const bottom = rect.top + rect.height + event.clientY - start.y;
				const maxRight = Math.max(...widthStops.map(({ x }) => x));
				const maxBottom = Math.max(...heightStops.map(({ y }) => y));
				const atMax = {
					height: heightStops.length > 0 && bottom > maxBottom + 6,
					width: widthStops.length > 0 && right > maxRight + 6
				};
				if ((atMax.width && !resizing.atMax.width) || (atMax.height && !resizing.atMax.height)) {
					announcement =
						atMax.width && atMax.height
							? $_('indicator_dashboard.max_size')
							: atMax.width
								? $_('indicator_dashboard.max_width')
								: $_('indicator_dashboard.max_height');
				}
				const height =
					heightStops.length > 0
						? nearest(heightStops, ({ y }) => y, Math.min(bottom, maxBottom))
						: undefined;
				resizing = {
					...resizing,
					atMax,
					fitHeight: height?.fitHeight ?? item.fitHeight,
					height: height?.height ?? item.height,
					pointer: { x: event.clientX, y: event.clientY },
					rows: height?.rowSpan ?? placement.rowSpan,
					width:
						widthStops.length > 0
							? nearest(widthStops, ({ x }) => x, Math.min(right, maxRight)).width
							: item.width
				};
			};

			const finish = (commit: boolean) => {
				const done = resizing;
				stopResizing?.();
				if (!done || !grid) {
					return;
				}
				const patch: Partial<IndicatorDashboardItem> = {
					...(done.fitHeight !== item.fitHeight ? { fitHeight: done.fitHeight } : {}),
					...(done.height !== item.height ? { height: done.height } : {}),
					...(done.width !== item.width ? { width: done.width } : {})
				};
				if (commit && Object.keys(patch).length > 0) {
					change(position, items[position].title, items[position].card, patch, grid);
				} else {
					announcement = $_('indicator_dashboard.announce.size_unchanged');
				}
				void focusCard(position);
			};

			const release = () => finish(true);
			const cancel = () => finish(false);
			// Esc cancels before anything else reacts to it, such as the menu button that kept the focus
			const escape = (event: KeyboardEvent) => {
				if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					finish(false);
				}
			};
			window.addEventListener('pointermove', move);
			window.addEventListener('pointerup', release);
			window.addEventListener('pointercancel', cancel);
			window.addEventListener('keydown', escape, true);
			stopResizing = () => {
				window.removeEventListener('pointermove', move);
				window.removeEventListener('pointerup', release);
				window.removeEventListener('pointercancel', cancel);
				window.removeEventListener('keydown', escape, true);
				stopResizing = undefined;
				resizing = undefined;
			};
		};
	}

	// On two columns every card takes the whole row, so only its height can be dragged.
	let resizeAxes = $derived<Resizing['axis'][]>(
		columns > 2 ? ['width', 'height', 'both'] : ['height']
	);

	// A tile of a list is as high as its rows need, so only its width can be dragged.
	let listResizeAxes = $derived<Resizing['axis'][]>(columns > 2 ? ['width'] : []);

	// Where the cards land with the height and width the resized card snaps to
	let previewPlacements = $derived(
		resizing &&
			placementsFor(
				items.map(({ item }, k) =>
					k === resizing?.position
						? {
								...item,
								fitHeight: resizing.fitHeight,
								height: resizing.height,
								width: resizing.width
							}
						: item
				)
			)
	);

	let preview = $derived(
		resizing && previewPlacements && rectOf(previewPlacements[resizing.position])
	);

	let placements = $derived(placementsFor(items.map(({ item }) => item)));

	// The line shows where the layout places the dragged card, which is not always where the
	// pointer is, as with a card too tall for the stack it is dropped into.
	let insertion = $derived(
		dragged && dropTarget && 'position' in dropTarget
			? insertionOf(
					items.map(({ item }) => item),
					dragged.position,
					positionFor(dragged.position, dropTarget),
					placementsFor
				)
			: undefined
	);

	// The other cards that the resized card moves, where they land
	let displaced = $derived(
		(previewPlacements ?? []).flatMap((placement, k) => {
			const shown = placements[k];
			return k === resizing?.position ||
				!shown ||
				(placement.column === shown.column &&
					placement.columnSpan === shown.columnSpan &&
					placement.row === shown.row &&
					placement.rowSpan === shown.rowSpan)
				? []
				: [rectOf(placement)];
		})
	);

	// Saves the items chosen in a picker and closes the picker once they are saved.
	async function saveFromPicker(item: IndicatorDashboardItem[], picker?: HTMLDialogElement) {
		try {
			const response = await saveContainer({
				...container,
				payload: { ...container.payload, item }
			});
			if (response.ok) {
				const updatedContainer = await response.json();
				container.payload = updatedContainer.payload;
				container.revision = updatedContainer.revision;
				picker?.close();
				return true;
			}
			const error = await response.json();
			alert(error.message);
		} catch (error) {
			console.error(error);
			alert($_('indicator_dashboard.save_failed'));
		}
		return false;
	}

	// Creates a card for each indicator, or tells the user that it failed.
	async function cardsFor(indicators: Array<{ guid: string; payload: { title: string } }>) {
		try {
			return await createIndicatorCards(container, indicators);
		} catch (error) {
			console.error(error);
			alert($_('indicator_dashboard.save_failed'));
			return undefined;
		}
	}

	// Each list chosen comes as a card, the indicators chosen as a card each or as one list. A new
	// list opens, so that it can be named.
	async function add(
		selected: string[],
		chosen: Array<{ guid: string; payload: { title: string; type: string } }>,
		{ combined }: { combined: boolean }
	) {
		const ordered = selected.flatMap((guid) => chosen.find((c) => c.guid === guid) ?? []);
		const lists = ordered.filter(
			({ guid, payload }) =>
				payload.type === payloadTypes.enum.indicator_list && !shownLists.includes(guid)
		);
		const indicators = ordered.filter(
			({ payload }) => payload.type !== payloadTypes.enum.indicator_list
		);
		let list: Container<IndicatorListPayload> | undefined;
		let cards: Array<{ guid: string }> = [];
		try {
			if (combined && indicators.length > 0) {
				list = await createIndicatorList(container, indicators);
			} else if (indicators.length > 0) {
				cards = await createIndicatorCards(container, indicators);
			}
		} catch (error) {
			console.error(error);
			alert($_('indicator_dashboard.save_failed'));
			return;
		}
		const added = [...lists, ...(list ? [list] : cards)].map(({ guid }) =>
			indicatorDashboardItemFor(guid)
		);
		if (!(await saveFromPicker([...container.payload.item, ...added], dialog)) || !list) {
			return;
		}
		announcement = $_('indicator_dashboard.announce.list_created', {
			values: { title: list.payload.title }
		});
		if (!inOverlay) {
			overlayLoader.history = [];
		}
		await goto(overlayURL(page.data, list.guid));
	}

	// A list keeps the indicators chosen, a card of one indicator gets a new card.
	function mayChooseIndicators(
		object: Container<IndicatorCardPayload> | Container<IndicatorListPayload>
	) {
		return isIndicatorListContainer(object) ? $ability.can('update', object) : mayAdd;
	}

	function startChoosing(
		object: Container<IndicatorCardPayload> | Container<IndicatorListPayload>,
		title: string
	) {
		choosing = { object, title };
		indicatorsDialog?.showModal();
	}

	// A list keeps the indicators chosen in their order, wherever it shows. A card of one indicator
	// is replaced by a new card of the indicator chosen, which takes its place and settings; the
	// card replaced stays as an object of its own.
	async function chooseIndicators(
		selected: string[],
		chosen: Array<{ guid: string; payload: { title: string } }>
	) {
		if (!choosing) {
			return;
		}
		const { object, title } = choosing;
		if (isIndicatorListContainer(object)) {
			// The list as loaded last, which may have changed since the dialog opened
			const list = loadedFor(object.guid)?.object;
			await saveList(list && isIndicatorListContainer(list) ? list : object, selected);
			return;
		}
		const indicator = chosen.find(({ guid }) => guid === selected[0]);
		const index = container.payload.item.findIndex((item) => item.object === object.guid);
		if (!indicator || index < 0 || indicator.guid === object.payload.indicator) {
			indicatorsDialog?.close();
			return;
		}
		const [card] = (await cardsFor([indicator])) ?? [];
		if (!card) {
			return;
		}
		replaced = { by: card.guid, object: object.guid };
		const item = container.payload.item.with(index, {
			...container.payload.item[index],
			object: card.guid
		});
		if (await saveFromPicker(item, indicatorsDialog)) {
			announcement = $_('indicator_dashboard.announce.replaced', {
				values: { new: indicator.payload.title, old: title }
			});
		} else {
			replaced = undefined;
		}
	}

	async function saveList(list: Container<IndicatorListPayload>, item: string[]) {
		try {
			const response = await saveContainer({ ...list, payload: { ...list.payload, item } });
			if (response.ok) {
				indicatorsDialog?.close();
				itemsResource.refetch();
				return;
			}
			// The list changed elsewhere; once loaded again, the choice can be applied to it.
			if (response.status === 412) {
				itemsResource.refetch();
			}
			const error = await response.json();
			alert(error.message);
		} catch (error) {
			console.error(error);
			alert($_('indicator_dashboard.save_failed'));
		}
	}
</script>

<header bind:this={header}>
	<svelte:element this={heading} class="details-heading">
		{#if mayUpdate}
			<label class="is-visually-hidden" for={idForTitle}>{$_('title')}</label>
			<AutoresizingTextarea
				bind:value={container.payload.title}
				id={idForTitle}
				onkeydown={(e) => {
					if (e.key === 'Enter') {
						e.preventDefault();
					}
				}}
				placeholder={$_('chapter.title.placeholder')}
				rows={1}
			/>
		{:else}
			{container.payload.title}
		{/if}
	</svelte:element>

	{#if editable}
		<ul class="inline-actions is-visible-on-hover">
			{#if mayAdd && container.payload.item.length > 0}
				<li>
					<button
						class="action-button action-button--size-l"
						onclick={() => dialog?.showModal()}
						type="button"
						{@attach tooltip($_('custom_collection.add_items'))}
					>
						<Plus />
						<span class="is-visually-hidden">{$_('custom_collection.add_items')}</span>
					</button>
				</li>
			{/if}

			<li>
				<ContainerSettingsDropdown bind:container bind:parentContainer bind:relatedContainers />
			</li>
		</ul>
	{/if}
</header>

{#if itemsResource.error}
	<p>{$_('indicator_dashboard.load_failed')}</p>
{:else if items.length > 0}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class={['board', 'wide', resizing && 'is-resizing']}
		ondragleave={(event) => {
			if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
				dropTarget = undefined;
			}
		}}
		style:--columns={columns}
		style:--grid-width="{gridWidth}px"
		style:--row-height="{rowHeight}px"
	>
		<div aria-hidden="true" bind:contentRect={remBox} class="rem-measure"></div>
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<ul
			bind:clientWidth={gridWidth}
			bind:this={grid}
			class={['indicators', (gridWidth === 0 || !remBox) && 'is-measuring']}
			ondragover={(event) => {
				// Between two cards, the insertion line keeps the place it shows.
				if (dropTarget && 'position' in dropTarget) {
					event.preventDefault();
				}
			}}
			ondrop={dropOnCard}
		>
			{#each items as { card, indicator, indicatorCards, indicators, item, object, related, title }, i (object.guid)}
				{@const { column, columnSpan, row, rowSpan } = placements[i]}
				{#snippet settings(iconFits: boolean)}
					<IndicatorDashboardCardMenu
						{card}
						count={items.length}
						{iconFits}
						{item}
						listURL={isIndicatorListContainer(object)
							? overlayURL(page.data, object.guid)
							: undefined}
						onchange={(patch, event) => change(i, title, card, patch, event)}
						onmove={(offset, event) => move(i, title, offset, event)}
						indicators={isIndicatorListContainer(object)
							? $_('indicator_dashboard.indicators.selected', {
									values: { count: indicatorsOf(object).length }
								})
							: indicator.payload.title}
						onindicators={mayChooseIndicators(object)
							? () => startChoosing(object, title)
							: undefined}
						onremove={(event) => remove(i, title, event)}
						position={i}
					/>
				{/snippet}
				<!-- Alt and the arrow keys move the focused card; the menu offers the same. -->
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
				<li
					aria-label={mayUpdate
						? $_('indicator_dashboard.card_label', {
								values: { count: items.length, position: i + 1, title }
							})
						: undefined}
					class:is-dragged={dragged?.position === i}
					draggable={mayUpdate}
					ondragend={stopDragging}
					ondragover={dragOverCard(i)}
					ondragstart={startDragging(i)}
					onkeydown={moveWithKeyboard(i, title)}
					onpointerdown={(event) => {
						pressedControl = (event.target as Element).closest('input, select') !== null;
					}}
					style:grid-column="{column} / span {columnSpan}"
					style:grid-row="{row} / span {rowSpan}"
					tabindex={mayUpdate ? 0 : undefined}
				>
					{#if isIndicatorListContainer(object)}
						{#snippet listSettings()}
							{@render settings(false)}
						{/snippet}
						<IndicatorDashboardListCard
							{columnSpan}
							container={object}
							entries={indicators.map(({ indicator }, k) => ({
								card: indicatorCards[k],
								indicator
							}))}
							{rowSpan}
							series={item.series}
							settings={mayUpdate ? listSettings : undefined}
							showLead={item.showLead}
							view={listViewOf(item.view)}
						/>
					{:else}
						<IndicatorDashboardCard
							{card}
							comparisonContainers={comparisonData.comparisonDataMap.get(indicator.guid)}
							container={indicator}
							series={item.series}
							height={shownHeight(rowSpan)}
							relatedContainers={related}
							settings={mayUpdate ? settings : undefined}
							showIcon={item.showIcon}
							size={numberSizeOf(rowSpan, item.width === indicatorDashboardWidths.enum['6/6'])}
							view={shownView(item.view, card)}
						/>
					{/if}
					{#if mayUpdate}
						{#each isIndicatorListContainer(object) ? listResizeAxes : resizeAxes as axis (axis)}
							<button
								aria-label={$_(`indicator_dashboard.resize_${axis}`)}
								class={['handle', `handle--${axis}`, 'system-layout']}
								onpointerdown={startResizing(i, axis)}
								tabindex="-1"
								title={$_(`indicator_dashboard.resize_${axis}`)}
								type="button"
							></button>
						{/each}
					{/if}
				</li>
			{/each}
		</ul>

		{#if dragged}
			<!-- The gaps and the insertion line lie over the grid while a card is dragged. -->
			<div aria-hidden="true" class="drag-layer system-layout">
				{#each dragged.gaps as gap, k (k)}
					<div
						class={['gap', dropTarget && 'gap' in dropTarget && dropTarget.gap === k && 'is-over']}
						ondragover={(event) => {
							event.preventDefault();
							dropTarget = { gap: k };
						}}
						ondrop={(event) => dropIntoGapAt(gap, event)}
						role="presentation"
						style:grid-column="{gap.column} / span {gap.columnSpan}"
						style:grid-row="{gap.row} / span {gap.rowSpan}"
					>
						{$_('indicator_dashboard.drop_here')}
					</div>
				{/each}
				{#if insertion}
					{@const { column, columnSpan, row, rowSpan } = placements[insertion.beside]}
					<div
						class={['insertion', `insertion--${insertion.edge}`]}
						style:grid-column="{column} / span {columnSpan}"
						style:grid-row="{row} / span {rowSpan}"
					></div>
				{/if}
			</div>
		{/if}

		{#if resizing && preview}
			<IndicatorDashboardResize {columns} {displaced} {preview} {resizing} {widthText} />
		{/if}
	</div>
{:else if mayUpdate && container.payload.item.length === 0}
	<p>{$_('indicator_dashboard.empty')}</p>
	{#if mayAdd}
		<div class="catalog">
			<button bind:this={emptyCatalogButton} onclick={() => dialog?.showModal()} type="button">
				<ChartMixed />
				{$_('custom_collection.add_items')}
			</button>
		</div>
	{/if}
{/if}

{#if mayUpdate}
	<p aria-live="polite" class="is-visually-hidden">{announcement}</p>

	<!-- Indicators a card shows already can be chosen again, lists cannot. -->
	<IndicatorPicker
		bind:dialog
		disabled={shownLists}
		disabledReason={$_('indicator_dashboard.already_shown')}
		insertAs
		marked={shownIndicators}
		markedReason={$_('indicator_dashboard.already_shown')}
		onconfirm={add}
		payloadType={[
			payloadTypes.enum.binary_indicator,
			payloadTypes.enum.indicator,
			payloadTypes.enum.indicator_list
		]}
		title={$_('custom_collection.dialog.title')}
	/>

	<IndicatorPicker
		bind:dialog={indicatorsDialog}
		marked={shownIndicators}
		markedReason={$_('indicator_dashboard.already_shown')}
		minimum={1}
		multiple={choosing !== undefined && isIndicatorListContainer(choosing.object)}
		onconfirm={chooseIndicators}
		ordered={choosing !== undefined && isIndicatorListContainer(choosing.object)}
		title={$_('indicator_dashboard.card_indicators')}
		value={choosing ? indicatorsOf(choosing.object) : []}
	/>
{/if}

<style>
	/* The board keeps the stacking of its cards, handles and layers to itself. It lies above the
	   sections that follow while a card menu is open or a card is resized. */
	.board {
		isolation: isolate;
		position: relative;
	}

	.board:has(:global([aria-expanded='true'])),
	.board.is-resizing {
		z-index: 1;
	}

	/* The layout places every card; the DOM keeps the order of the items for screen readers. */
	.indicators,
	.drag-layer {
		display: grid;
		gap: 1rem;
		grid-auto-rows: var(--row-height);
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
	}

	.indicators {
		position: relative;
		z-index: 1;
	}

	/* Each card keeps its handles with it, and a card with its menu open lies above the others and
	   their handles. */
	.indicators > li {
		position: relative;
		z-index: 0;
	}

	.indicators > li:has(:global([aria-expanded='true'])) {
		z-index: 1;
	}

	/* While a card is resized, the cards lose their surface and the glow of the target check, so
	   the grid shows behind them. */
	.board.is-resizing .indicators :global(.card) {
		background: transparent;
		box-shadow: none;
	}

	.board.is-resizing,
	.board.is-resizing :global(*) {
		user-select: none;
	}

	/* Handles at the right edge, the bottom edge and the corner, half over the card */
	.handle {
		background-color: var(--color-surface-default);
		border: 1px solid var(--color-border-accent-strong);
		box-shadow: var(--shadow-sm);
		display: none;
		padding: 0;
		position: absolute;
		touch-action: none;
		z-index: 2;
	}

	/* A larger area to grab */
	.handle::before {
		content: '';
		inset: -8px;
		position: absolute;
	}

	.handle--width {
		border-radius: 5px;
		cursor: ew-resize;
		height: 36px;
		margin-top: -18px;
		right: -5px;
		top: 50%;
		width: 10px;
	}

	.handle--height {
		border-radius: 5px;
		bottom: -5px;
		cursor: ns-resize;
		height: 10px;
		left: 50%;
		margin-left: -18px;
		width: 36px;
	}

	.handle--both {
		border-radius: 50%;
		bottom: -5px;
		cursor: nwse-resize;
		height: 14px;
		right: -5px;
		width: 14px;
	}

	/* No handles on touch screens, where the menu sets the size, nor while the menu is open */
	@media (hover: hover) and (pointer: fine) {
		.board:not(.is-resizing)
			.indicators
			> li:not(.is-dragged, :has(:global([aria-expanded='true']))):is(:hover, :focus-within)
			> .handle {
			display: block;
		}
	}

	.indicators > li {
		border-radius: var(--card-border-radius);
	}

	.indicators > li[draggable='true'] {
		cursor: grab;
	}

	.indicators > li:focus-visible {
		outline: 2px solid var(--focus-color);
		outline-offset: 2px;
	}

	/* The dragged card stays in its place until it is dropped. */
	.indicators > li.is-dragged {
		opacity: 0.5;
	}

	/* Only the gaps take the dragged card; the cards below stay targets for the insertion line. */
	.drag-layer {
		inset: 0;
		pointer-events: none;
		position: absolute;
		z-index: 2;
	}

	.gap {
		align-items: center;
		background-color: var(--color-background-accent-subtle);
		border: 2px dashed var(--color-border-accent-strong);
		border-radius: var(--card-border-radius);
		color: var(--color-text-accent-default);
		display: flex;
		font-size: 0.875rem;
		font-weight: 500;
		justify-content: center;
		pointer-events: auto;
	}

	.gap.is-over {
		background-color: var(--color-background-accent-default);
	}

	/* A bar in the middle of the gap between two cards, beside or below each other */
	.insertion {
		position: relative;
	}

	.insertion::before {
		background-color: var(--color-background-accent-strong);
		border-radius: 2px;
		content: '';
		position: absolute;
	}

	.insertion--left::before,
	.insertion--right::before {
		bottom: 0;
		top: 0;
		width: 4px;
	}

	.insertion--top::before,
	.insertion--bottom::before {
		height: 4px;
		left: 0;
		right: 0;
	}

	.insertion--left::before {
		left: calc(-0.5rem - 2px);
	}

	.insertion--right::before {
		right: calc(-0.5rem - 2px);
	}

	.insertion--top::before {
		top: calc(-0.5rem - 2px);
	}

	.insertion--bottom::before {
		bottom: calc(-0.5rem - 2px);
	}

	/* The cards are placed once the width of the grid is known, so they do not jump. */
	.is-measuring {
		visibility: hidden;
	}

	.rem-measure {
		height: 0;
		position: absolute;
		visibility: hidden;
		width: 1rem;
	}
</style>
