<script lang="ts">
	import { _ } from 'svelte-i18n';
	import tooltip from '$lib/attachments/tooltip';
	import Dropdown from '$lib/components/Dropdown.svelte';
	import { type Status, status } from '$lib/models';
	import { statusColors, statusIcons } from '$lib/theme/models';

	interface Props {
		editable?: boolean;
		labelFn?: (s: Status) => string;
		offset?: [number, number];
		options?: Status[];
		value: Status;
	}

	let {
		editable = false,
		labelFn,
		offset = [0, 4],
		options,
		value = $bindable()
	}: Props = $props();

	const StatusIcon = $derived(statusIcons.get(value));

	function label(s: Status): string {
		return labelFn ? labelFn(s) : $_(s);
	}

	let effectiveOptions = $derived(options ?? status.options);
</script>

{#if editable}
	<Dropdown {offset}>
		{#snippet button(popover)}
			<button {@attach tooltip($_('status'))} class="dropdown-button" use:popover.button>
				<span class="badge badge--large badge--{statusColors.get(value)}">
					<StatusIcon />
					<span class="truncated">{label(value)}</span>
				</span>
			</button>
		{/snippet}

		{#snippet panel(popover)}
			<fieldset class="listbox">
				{#each effectiveOptions.map( (o) => ({ label: label(o), value: o }) ) as option (option.value)}
					{@const StatusIcon = statusIcons.get(option.value)}
					<label>
						<input
							bind:group={value}
							onchange={() => popover.close()}
							type="radio"
							value={option.value}
						/>
						<span class="badge badge--large badge--{statusColors.get(option.value)}">
							<StatusIcon />
							<span class="truncated">{option.label}</span>
						</span>
					</label>
				{/each}
			</fieldset>
		{/snippet}
	</Dropdown>
{:else}
	<span {@attach tooltip($_('status'))} class="badge badge--large badge--{statusColors.get(value)}">
		<StatusIcon />
		<span class="truncated">{label(value)}</span>
	</span>
{/if}
