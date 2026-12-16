import { getContext, setContext } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { SvelteSet } from 'svelte/reactivity';

const key = {};

interface BulkAction {
	actions: string[];
	// Acts on those of the selected containers that the provider handles itself, such as included
	// templates, which are taken out of a workspace instead of being deleted. Returns the guids left
	// for the bulk action endpoint.
	handleSeparately?: (action: 'delete' | 'update', guids: string[]) => Promise<string[]>;
	name?: string;
	onSuccess?: () => void;
	registerTarget?: Attachment<HTMLInputElement>;
	selected: SvelteSet<string>;
	targets?: SvelteSet<HTMLInputElement>;
}

export function setBulkActionContext(context: BulkAction) {
	const targets = new SvelteSet<HTMLInputElement>();

	const registerTarget: Attachment<HTMLInputElement> = (element) => {
		targets.add(element);
		return () => targets.delete(element);
	};

	setContext(key, {
		name: `bulk-action-context-${crypto.randomUUID()}`,
		targets,
		registerTarget,
		...context
	});
}

export function getBulkActionContext() {
	return getContext(key) as Omit<BulkAction, 'name' | 'registerTarget' | 'targets'> &
		Required<Pick<BulkAction, 'name' | 'registerTarget' | 'targets'>>;
}
