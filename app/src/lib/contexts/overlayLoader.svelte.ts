import { resource } from 'runed';
import { createContext, untrack } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import loadOverlay from '$lib/client/loadOverlay';
import {
	type OverlayData,
	type OverlayTarget,
	overlayTargetOf,
	translateLegacyFragment
} from '$lib/overlays';
import { contextHandedOnBy, pageView } from '$lib/templateContext';

export interface OverlayLoaderContext {
	// Where the fragment of the page URL points the overlay to.
	readonly target: OverlayTarget | undefined;
	readonly current: OverlayData | undefined;
	// The URL fragments (without the leading #) visited since an overlay was
	// opened.
	history: string[];
}

// Holds the data of the overlay that the fragment of the page URL points to
// and the fragments visited since an overlay was opened.
// Must be created during component initialization.
export function createOverlayLoaderContext(): OverlayLoaderContext {
	// Links used to name overlays by a key, e.g. #view=<guid>. Such a fragment
	// is treated as the one that names the page of the overlay and replaced by
	// it in the address bar. So is a fragment without the context it is opened
	// in, see withHandedOnContext.
	const fragment = $derived.by(() => {
		const given = page.url.hash.substring(1);
		const named = translateLegacyFragment(given, page.data) ?? given;
		return untrack(() => withHandedOnContext(named));
	});

	// Links don't know the context of the view they are in, see isEditableIn in
	// $lib/templateScopes, so the page of the container they open takes on the
	// context that the view hands on: the overlay shown, or else the page below,
	// which is also the view of a link on the page, since that empties the
	// history, see Card. It is kept in the address bar, so that going back,
	// reloading or showing the page in full screen leaves it in the same context.
	function withHandedOnContext(fragment: string) {
		const target = targetOf(fragment);
		// a team is no container that templates are edited in
		if (
			!target ||
			target.route.id === '/[guid=uuid]/team' ||
			target.url.searchParams.has('context')
		) {
			return fragment;
		}
		const shownTarget = history.length > 0 ? targetOf(history[history.length - 1]) : undefined;
		const context =
			shownTarget && overlay.current
				? contextHandedOnBy(overlay.current, shownTarget.url.searchParams)
				: contextHandedOnBy(pageView(), page.url.searchParams);
		if (context === undefined) {
			return fragment;
		}
		target.url.searchParams.set('context', context);
		return `${target.url.pathname}${target.url.search}`;
	}

	// The page shown in the overlay has the origin of the page below it. Only
	// the origin is taken from the page URL, so that the target stays the same
	// while the page below changes.
	const origin = $derived(page.url.origin);

	function targetOf(fragment: string) {
		return overlayTargetOf(new URL(`${origin}/#${fragment}`));
	}

	const target = $derived(targetOf(fragment));

	// the members and team overlays reload after invalidateAll, so their
	// rosters follow the edits made inside them, and so do the templates, which
	// change when templates are included in a workspace or taken out of it
	const reloadTrigger = $derived(
		target?.route.id === '/[guid=uuid]/[contentGuid=uuid]/all/members' ||
			target?.route.id === '/[guid=uuid]/team' ||
			target?.route.id === '/[guid=uuid]/[contentGuid=uuid]/templates/catalog'
			? page.data
			: undefined
	);

	const overlay = resource(
		[() => fragment, () => reloadTrigger],
		async ([fragment], _, { data: previous, signal }) => {
			const target = targetOf(fragment);
			const data = target ? await loadOverlay(target, signal) : undefined;
			// resource() keeps the result of a superseded request unless it rejects
			signal.throwIfAborted();
			// an overlay that fails to load leaves the previous one in place
			return data === null ? previous : data;
		}
	);

	// replace a fragment that names the overlay by a key, or lacks its context,
	// in the address bar
	$effect(() => {
		if (fragment === page.url.hash.substring(1)) {
			return;
		}
		const replace = () =>
			goto(`#${fragment}`, { keepFocus: true, noScroll: true, replaceState: true });
		// SvelteKit updates page.url for a link to a fragment before the browser
		// follows the link and adds an entry to the history for it. Replacing the
		// address before that would replace the entry of the page the link is on.
		if (window.location.hash === page.url.hash) {
			replace();
		} else {
			addEventListener('hashchange', replace, { once: true });
			return () => removeEventListener('hashchange', replace);
		}
	});

	let history = $state.raw<string[]>([]);

	$effect(() => {
		const visited = fragment;
		untrack(() => {
			if (visited === '') {
				history = [];
			} else if (visited !== history[history.length - 1]) {
				history = [...history, visited];
			}
		});
	});

	return {
		get target() {
			return target;
		},
		get current() {
			return overlay.current;
		},
		get history() {
			return history;
		},
		set history(value) {
			history = value;
		}
	};
}

export const [getOverlayLoaderContext, setOverlayLoaderContext] =
	createContext<OverlayLoaderContext>();
