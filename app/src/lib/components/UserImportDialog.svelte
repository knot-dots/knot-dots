<script lang="ts">
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { _ } from 'svelte-i18n';
	import Dialog from '$lib/components/Dialog.svelte';
	import { getToastContext } from '$lib/contexts/toast';
	import type { UserImportIssue, UserImportPlan } from '$lib/userImportPlan';

	interface Props {
		dialog: HTMLDialogElement;
	}

	let { dialog = $bindable() }: Props = $props();

	const toast = getToastContext();

	let file: File | undefined = $state();

	let input: HTMLInputElement;

	let pending = $state(false);

	let plan: UserImportPlan | undefined = $state();

	let failure: string | undefined = $state();

	const applicable = $derived(
		plan !== undefined &&
			plan.issues.length === 0 &&
			plan.additions.length + plan.removals.length > 0
	);

	function reset() {
		file = undefined;
		plan = undefined;
		failure = undefined;
		input.value = '';
	}

	function issueMessage({ code, line, value }: UserImportIssue) {
		return $_(`user_management.import.issue.${code}`, {
			values: {
				line,
				value: code === 'missing_column' ? $_(`user_management.import.column.${value}`) : value
			}
		});
	}

	// both actions read the file again, so applying never relies on the preview
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!file || pending) return;

		const action = applicable ? 'applyImport' : 'previewImport';
		const body = new FormData();
		body.set('csv', file);

		pending = true;
		failure = undefined;
		try {
			const response = await fetch(`?/${action}`, {
				body,
				headers: { 'x-sveltekit-action': 'true' },
				method: 'POST'
			});
			const result = deserialize(await response.text());

			if (result.type === 'success' && result.data?.applied) {
				const { additions, removals } = result.data.applied as {
					additions: number;
					removals: number;
				};
				toast({
					heading: $_('user_management.import.heading'),
					message: $_('user_management.import.success', { values: { additions, removals } }),
					status: 'success'
				});
				reset();
				dialog.close();
				await invalidateAll();
			} else if ((result.type === 'success' || result.type === 'failure') && result.data?.plan) {
				plan = result.data.plan as UserImportPlan;
			} else if (result.type === 'error') {
				failure = result.error?.message ?? $_('invite.failure');
			} else {
				failure = $_('invite.failure');
			}
		} catch (error) {
			console.log(error);
			failure = $_('invite.failure');
		} finally {
			pending = false;
		}
	}
</script>

<Dialog bind:dialog>
	<form onsubmit={submit}>
		<h3>{$_('user_management.import.heading')}</h3>
		<p class="help">{$_('user_management.import.help')}</p>
		<label>
			{$_('import.csv_file')}
			<input
				accept="text/csv,.csv"
				bind:this={input}
				onchange={(event) => {
					file = event.currentTarget.files?.[0];
					plan = undefined;
					failure = undefined;
				}}
				required
				type="file"
			/>
		</label>

		{#if failure}
			<p class="failure" role="alert">{failure}</p>
		{/if}

		{#if plan}
			<div class="plan" aria-live="polite">
				{#if plan.issues.length > 0}
					<section>
						<h4>
							{$_('user_management.import.issues', { values: { count: plan.issues.length } })}
						</h4>
						<ul class="issues">
							{#each plan.issues as issue, index (index)}
								<li>{issueMessage(issue)}</li>
							{/each}
						</ul>
					</section>
				{:else if !applicable}
					<p>{$_('user_management.import.nothing')}</p>
				{/if}

				{#if plan.additions.length > 0}
					<section>
						<h4>
							{$_('user_management.import.additions', {
								values: { count: plan.additions.length }
							})}
						</h4>
						<ul>
							{#each plan.additions as addition (`${addition.email}:${addition.unit.guid}`)}
								<li>
									<span>{addition.email}</span>
									<span class="details">
										{addition.unit.name} · {$_(`role.${addition.role}`)}
										{#if !addition.subject}
											· {$_('user_management.import.invitation')}
										{/if}
									</span>
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				{#if plan.removals.length > 0}
					<section>
						<h4>
							{$_('user_management.import.removals', {
								values: { count: plan.removals.length }
							})}
						</h4>
						<ul>
							{#each plan.removals as removal (removal.subject)}
								<li>
									<span>{removal.name}</span>
									{#if removal.email !== removal.name}
										<span class="details">{removal.email}</span>
									{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				{#if plan.kept.length > 0}
					<section>
						<h4>
							{$_('user_management.import.kept', { values: { count: plan.kept.length } })}
						</h4>
						<ul>
							{#each plan.kept as kept (kept.subject)}
								<li>
									<span>{kept.name}</span>
									<span class="details">
										{$_(`user_management.import.kept_reason.${kept.reason}`)}
									</span>
								</li>
							{/each}
						</ul>
					</section>
				{/if}

				{#if plan.unchanged > 0}
					<p>
						{$_('user_management.import.unchanged', { values: { count: plan.unchanged } })}
					</p>
				{/if}
			</div>
		{/if}

		<button
			class="button-primary system-primary"
			disabled={pending || (plan !== undefined && !applicable)}
			type="submit"
		>
			{applicable ? $_('user_management.import.apply') : $_('user_management.import.check')}
		</button>
	</form>
</Dialog>

<style>
	form h3 {
		margin-bottom: 1rem;
	}

	form button {
		display: block;
		margin-top: 1.5rem;
		width: 100%;
	}

	form label {
		display: block;
		margin-top: 1rem;
	}

	form input {
		display: block;
		width: 100%;
	}

	.help {
		color: var(--color-gray-600);
		font-size: 0.875rem;
	}

	.failure,
	.issues {
		color: var(--color-red-600);
	}

	.plan {
		display: flex;
		flex-direction: column;
		font-size: 0.875rem;
		gap: 1rem;
		margin-top: 1rem;
	}

	.plan h4 {
		font-size: 0.875rem;
		font-weight: 600;
		margin-bottom: 0.25rem;
	}

	.plan ul {
		max-height: 10rem;
		overflow-y: auto;
	}

	.plan li {
		display: flex;
		flex-direction: column;
		padding: 0.25rem 0;
	}

	.plan .issues li {
		display: list-item;
	}

	.details {
		color: var(--color-gray-500);
	}
</style>
