<script lang="ts">
	import { getContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import Maximize from '~icons/knotdots/maximize';
	import Minimize from '~icons/knotdots/minimize';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import { getLastOverlayContext } from '$lib/contexts/lastOverlay';
	import { getOverlayContext } from '$lib/contexts/overlay.svelte';
	import { overlayKey } from '$lib/models';

	const overlay = getOverlayContext();

	let fullScreen = getContext<{ enabled: boolean }>('overlayFullScreen');

	let lastOverlay = getLastOverlayContext();

	let href = $derived.by(() => {
		if (!overlay.current?.container) {
			return '';
		}

		const routeParams = {
			guid: (page.data.currentOrganizationalUnit ?? page.data.currentOrganization).guid,
			contentGuid: overlay.current.container.guid
		};

		switch (overlay.current?.key) {
			case overlayKey.enum['chapters']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/all/level', routeParams);
			case overlayKey.enum['table']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/all/table', routeParams);
			case overlayKey.enum['view']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]', routeParams);
			case overlayKey.enum['goal-iooi']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/iooi/board', routeParams);
			case overlayKey.enum['measure-iooi']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/iooi/board', routeParams);
			case overlayKey.enum['indicators']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/indicators/catalog', routeParams);
			case overlayKey.enum['resources']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/resources/catalog', routeParams);
			case overlayKey.enum.templates:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/templates/catalog', routeParams);
			case overlayKey.enum['measure-monitoring']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/all/monitoring', routeParams);
			case overlayKey.enum['measures']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/measures/status', routeParams);
			case overlayKey.enum['members']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/all/members', routeParams);
			case overlayKey.enum['tasks']:
				return resolve('/[guid=uuid]/[contentGuid=uuid]/tasks/status', routeParams);
			case overlayKey.enum.team:
				return resolve('/[guid=uuid]/team', { guid: overlay.current.container.guid });
			default:
				return '';
		}
	});
</script>

{#if href}
	<a
		{@attach tooltip($_('full_screen'))}
		class="action-button"
		aria-label={$_('full_screen')}
		{href}
		onclick={() => {
			lastOverlay.url = page.url;
			lastOverlay.pageTitle = page.data.title;
		}}
	>
		<Maximize />
	</a>
{:else}
	<button
		class="action-button"
		aria-label={$_('full_screen')}
		onclick={() => (fullScreen.enabled = !fullScreen.enabled)}
		{@attach tooltip($_('full_screen'))}
	>
		{#if fullScreen.enabled}<Minimize />{:else}<Maximize />{/if}
	</button>
{/if}

<style>
	.action-button {
		flex-shrink: 0;
	}
</style>
