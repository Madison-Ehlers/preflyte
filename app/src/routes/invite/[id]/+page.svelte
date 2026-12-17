<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components/ui/button';
	import { ROLE_LABEL } from '$lib/roles';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Invite · Preflyte</title></svelte:head>

<div class="mx-auto max-w-md py-24 text-center">
	{#if data.invitation}
		<p class="text-sm text-muted-foreground">{data.invitation.inviter} invited you to</p>
		<h1 class="mt-2 text-2xl font-semibold tracking-tight">{data.invitation.workspace}</h1>
		<p class="mt-2 text-sm text-muted-foreground">
			as {ROLE_LABEL[data.invitation.role] ?? data.invitation.role}
		</p>
		<div class="mt-8 flex justify-center gap-2">
			<form method="POST" action="?/accept" use:enhance><Button type="submit">Join</Button></form>
			<form method="POST" action="?/decline" use:enhance>
				<Button type="submit" variant="ghost">No thanks</Button>
			</form>
		</div>
	{:else}
		<h1 class="text-2xl font-semibold tracking-tight">Invite can’t be used</h1>
		<p class="mt-4 text-sm text-muted-foreground">{data.problem}</p>
		<p class="mt-2 text-sm text-muted-foreground">
			You’re signed in as {data.signedInAs}. Invites only work for the email they were sent to.
		</p>
	{/if}
	{#if form?.error}<p class="mt-4 text-sm text-destructive">{form.error}</p>{/if}
</div>
