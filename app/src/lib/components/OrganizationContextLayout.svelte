<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { asset } from '$app/paths';
	import { page } from '$app/state';
	import { env } from '$env/dynamic/public';
	import createAreaSeriesLoader from '$lib/client/createAreaSeriesLoader';
	import createComputedProgressLoader from '$lib/client/createComputedProgressLoader';
	import SignupDialog from '$lib/components/SignupDialog.svelte';
	import Toast from '$lib/components/Toast.svelte';
	import UppyDashboardService from '$lib/components/UppyDashboardService.svelte';
	import { setAreaSeriesLoaderContext } from '$lib/contexts/areaSeriesLoader';
	import { setComputedProgressContext } from '$lib/contexts/computedProgress';
	import { createEditModeContext, setEditModeContext } from '$lib/contexts/editMode.svelte';
	import { setFavoriteListContext } from '$lib/contexts/favoriteList';
	import { setLastOverlayContext } from '$lib/contexts/lastOverlay';
	import {
		createOverlayLoaderContext,
		setOverlayLoaderContext
	} from '$lib/contexts/overlayLoader.svelte';
	import { createReviewContext, setReviewContext } from '$lib/contexts/review.svelte';
	import { setToastContext, type ToastProps } from '$lib/contexts/toast';
	import { createPageViewParams, setViewParamsContext } from '$lib/contexts/viewParams';
	import { organizationURLFor, resolvedPathnameOf } from '$lib/organizationURLs';
	import { user } from '$lib/stores';
	import transformFileURL from '$lib/transformFileURL';
	import '../../app.css';

	// The layout of the pages of an organization or organizational unit, and of
	// the pages of the user, which are shown in the context of an organization.
	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();

	// svelte-ignore non_reactive_update
	let dialog: HTMLDialogElement;

	onMount(() => {
		if (page.data.user) {
			dialog.showModal();
		}
	});

	let lastOverlay = $state({
		url: undefined
	});

	setLastOverlayContext(lastOverlay);

	let toasts = $state([] as ToastProps[]);

	function addToast(toast: ToastProps) {
		toasts = [...toasts, toast];
	}

	function removeToast(index: number) {
		toasts = toasts.filter((_, i) => i !== index);
	}

	setToastContext(addToast);

	let favoriteList = $state({
		organization: page.data.currentOrganization.payload.favorite,
		organizationalUnit: page.data.currentOrganizationalUnit?.payload.favorite ?? [],
		platform: page.data.defaultOrganization.payload.platformFavorite ?? [],
		user: [...($user.settings.favorite ?? [])]
	});

	// page.data is replaced whenever a load reruns, but the organization and the
	// organizational unit in it stay the same objects until the server load reloads them
	// or +layout.ts takes over a newer version saved in the browser. Their favorites are
	// therefore only taken over when the objects are replaced, so that an earlier version
	// doesn't undo favorites saved in the meantime.
	const currentOrganization = $derived(page.data.currentOrganization);
	const currentOrganizationalUnit = $derived(page.data.currentOrganizationalUnit);

	$effect(() => {
		favoriteList.organization = currentOrganization.payload.favorite;
		favoriteList.organizationalUnit = currentOrganizationalUnit?.payload.favorite ?? [];
	});

	setFavoriteListContext(favoriteList);

	setComputedProgressContext(createComputedProgressLoader());

	setAreaSeriesLoaderContext(createAreaSeriesLoader());

	setReviewContext(createReviewContext());

	setOverlayLoaderContext(createOverlayLoaderContext());

	setViewParamsContext(createPageViewParams());

	setEditModeContext(createEditModeContext());

	const title = $derived.by(() => {
		if (!page.data.currentOrganization) {
			return '';
		}

		let title = page.data.currentOrganization.payload.name;

		// Add organizational unit if present
		if (page.data.currentOrganizationalUnit) {
			title += ' / ' + page.data.currentOrganizationalUnit.payload.name;
		}

		// Add title from page.data if present
		if (page.data.title) {
			title += ' / ' + page.data.title;
		}

		return title;
	});

	const canonicalURL = $derived(
		organizationURLFor(
			resolvedPathnameOf(page),
			page.data.currentOrganization.guid,
			page.data,
			page.url.searchParams
		).toString()
	);
</script>

<svelte:head>
	{#if title}
		<title>{title}</title>
	{/if}

	<link rel="canonical" href={canonicalURL} />

	{#if page.data.currentOrganization?.payload.customFavicon}
		<link
			rel="icon"
			href={transformFileURL(page.data.currentOrganization.payload.customFavicon.url)}
			type={page.data.currentOrganization.payload.customFavicon.type}
		/>
	{:else}
		<link rel="icon" href={asset('/favicon.svg')} sizes="any" type="image/svg+xml" />
	{/if}

	{#if env.PUBLIC_MATOMO_CONTAINER_ID && page.data.currentOrganization?.payload.useAnalytics}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html `<script>
	// eslint-disable-next-line no-useless-assignment
  var _mtm = window._mtm = window._mtm || [];
  _mtm.push({'mtm.startTime': (new Date().getTime()), 'event': 'mtm.Start'});
  (function() {
    var d=document, g=d.createElement('script'), s=d.getElementsByTagName('script')[0];
    g.async=true; g.src='https://cdn.matomo.cloud/knotdots.matomo.cloud/container_${env.PUBLIC_MATOMO_CONTAINER_ID}.js'; s.parentNode.insertBefore(g,s);
  })();
</script>`}
	{/if}
</svelte:head>

{@render children()}

<div class="toasts">
	{#each toasts as toast, index (index)}
		<Toast {...toast} onclose={() => removeToast(index)} />
	{/each}
</div>

<SignupDialog bind:dialog />
<UppyDashboardService />

<style>
	.toasts {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		position: fixed;
		right: 3rem;
		top: 6rem;
		width: min(20rem, 80%);
		z-index: 1000;
	}
</style>
