<script lang="ts">
	import { goto } from '$app/navigation';
	import { getViewParamsContext } from '$lib/contexts/viewParams';
	import InlineFilterDropDown from '$lib/components/InlineFilterDropDown.svelte';

	type OptionWithSub = {
		count?: number;
		value: string;
		label: string;
		guid?: string;
		icon?: string;
		subOptions?: OptionWithSub[];
	};

	interface Props {
		initialValue?: string[];
		key: string;
		label?: string;
		options: OptionWithSub[];
	}

	let { initialValue = [], key, label, options }: Props = $props();

	const viewParams = getViewParamsContext();

	const changeKey = $derived.by(() => `${key}Changed`);

	let selectedFromUrl = $derived.by(() => {
		const params = viewParams.current;
		return initialValue.length == 0 || params.has(changeKey) ? params.getAll(key) : initialValue;
	});

	function updateUrl(value: string[]) {
		const query = new URLSearchParams(viewParams.current);
		query.delete(key);
		if (initialValue.length > 0) {
			query.set(changeKey, '');
		}
		value.forEach((s) => query.append(key, s));
		goto(viewParams.href(query), { keepFocus: true });
	}
</script>

<InlineFilterDropDown
	{key}
	{label}
	mode="select"
	{options}
	bind:value={() => selectedFromUrl, (v) => updateUrl(v)}
/>
