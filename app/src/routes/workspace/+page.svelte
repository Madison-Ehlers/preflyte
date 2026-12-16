<script lang="ts">
	import { enhance } from '$app/forms';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { can, ROLE_HINT, ROLE_LABEL, ROLES, type Role } from '$lib/roles';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const canManagePeople = $derived(can(data.role, { member: ['update'] }));
	const canInvite = $derived(can(data.role, { invitation: ['create'] }));
	const canRename = $derived(can(data.role, { organization: ['update'] }));
	const canKeys = $derived(can(data.role, { apiKey: ['create'] }));
	const others = $derived((data.me?.workspaces ?? []).filter((w) => w.id !== data.workspace?.id));

	let copied = $state<string | null>(null);
	async function copy(value: string) {
		await navigator.clipboard.writeText(value);
		copied = value;
		setTimeout(() => (copied = null), 1500);
	}
	const inviteLink = (id: string) => `${data.origin}/invite/${id}`;
	const roleLabel = (r: string | null) => ROLE_LABEL[r as Role] ?? r ?? '';
</script>

<svelte:head><title>Workspace · Preflyte</title></svelte:head>

<div class="max-w-2xl space-y-14 py-12">
	{#if data.workspace}
		<section>
			{#if canRename}
				<form method="POST" action="?/rename" use:enhance class="flex gap-2">
					<input
						name="name"
						value={data.workspace.name}
						aria-label="Workspace name"
						required
						class="min-w-0 flex-1 rounded-md border border-transparent bg-transparent text-2xl font-semibold tracking-tight outline-none hover:border-input focus:border-input focus:px-2"
					/>
					<Button type="submit" variant="ghost" size="sm">Rename</Button>
				</form>
			{:else}
				<h1 class="text-2xl font-semibold tracking-tight">{data.workspace.name}</h1>
			{/if}
			<p class="mt-1 text-sm text-muted-foreground">
				Your role: {roleLabel(data.role)}
			</p>
		</section>

		<section>
			<h2 class="text-sm font-medium text-muted-foreground">People</h2>
			<ul class="mt-3 divide-y border-y">
				{#each data.members as m (m.id)}
					<li class="flex items-center gap-3 py-3">
						{#if m.image}
							<img src={m.image} alt="" class="size-7 rounded-full" />
						{:else}
							<span class="grid size-7 place-items-center rounded-full bg-muted text-xs">
								{m.name.slice(0, 1).toUpperCase()}
							</span>
						{/if}
						<span class="min-w-0 flex-1">
							<span class="block truncate text-sm font-medium">
								{m.name}{m.userId === data.myUserId ? ' (you)' : ''}
							</span>
							<span class="block truncate text-xs text-muted-foreground">{m.email}</span>
						</span>
						{#if canManagePeople && m.userId !== data.myUserId}
							<form method="POST" action="?/setRole" use:enhance>
								<input type="hidden" name="memberId" value={m.id} />
								<select
									name="role"
									aria-label="Role for {m.name}"
									class="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
									onchange={(e) => e.currentTarget.form?.requestSubmit()}
								>
									{#each ROLES as r (r)}
										<option value={r} selected={m.role === r}>{ROLE_LABEL[r]}</option>
									{/each}
								</select>
							</form>
							<form method="POST" action="?/remove" use:enhance>
								<input type="hidden" name="memberId" value={m.id} />
								<Button type="submit" variant="ghost" size="sm" aria-label="Remove {m.name}">
									Remove
								</Button>
							</form>
						{:else}
							<Badge variant="outline">{roleLabel(m.role)}</Badge>
						{/if}
					</li>
				{/each}
			</ul>

			{#if canInvite}
				<form method="POST" action="?/invite" use:enhance class="mt-4 flex gap-2">
					<Input
						name="email"
						type="email"
						placeholder="Email they use on GitHub"
						required
						aria-label="Email"
					/>
					<select
						name="role"
						aria-label="Role"
						class="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
					>
						{#each ROLES as r (r)}
							<option value={r} selected={r === 'member'} title={ROLE_HINT[r]}>
								{ROLE_LABEL[r]}
							</option>
						{/each}
					</select>
					<Button type="submit">Invite</Button>
				</form>
				{#if form?.invited}
					<p class="mt-3 text-sm">
						Send {form.invited.email} this link:
						<button
							type="button"
							class="font-mono text-xs underline underline-offset-4"
							onclick={() => copy(inviteLink(form.invited.id))}
						>
							{copied === inviteLink(form.invited.id) ? 'Copied' : inviteLink(form.invited.id)}
						</button>
					</p>
				{/if}

				{#if data.invitations.length}
					<h3 class="mt-8 text-xs font-medium text-muted-foreground">Waiting to join</h3>
					<ul class="mt-2 divide-y border-y">
						{#each data.invitations as inv (inv.id)}
							<li class="flex items-center gap-3 py-2 text-sm">
								<span class="flex-1 truncate">{inv.email}</span>
								<Badge variant="outline">{roleLabel(inv.role)}</Badge>
								<Button variant="ghost" size="sm" onclick={() => copy(inviteLink(inv.id))}>
									{copied === inviteLink(inv.id) ? 'Copied' : 'Copy link'}
								</Button>
								<form method="POST" action="?/cancelInvite" use:enhance>
									<input type="hidden" name="invitationId" value={inv.id} />
									<Button type="submit" variant="ghost" size="sm">Cancel</Button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</section>

		{#if canKeys}
			<section>
				<h2 class="text-sm font-medium text-muted-foreground">API keys</h2>
				<p class="mt-1 text-xs text-muted-foreground">
					For agents and scripts: <code>Authorization: Bearer &lt;key&gt;</code>. Each key acts on
					this workspace only.
				</p>

				{#if form?.newKey}
					<div class="mt-4 rounded-md border border-[var(--good)]/40 p-3 text-sm">
						<p>Copy “{form.newKey.name}” now. It won’t be shown again.</p>
						<button
							type="button"
							class="mt-2 block w-full truncate text-left font-mono text-xs"
							onclick={() => copy(form.newKey.key)}
						>
							{copied === form.newKey.key ? 'Copied' : form.newKey.key}
						</button>
					</div>
				{/if}

				{#if data.keys.length}
					<ul class="mt-4 divide-y border-y">
						{#each data.keys as k (k.id)}
							<li class="flex items-center gap-3 py-2 text-sm">
								<span class="flex-1 truncate">{k.name}</span>
								<span class="font-mono text-xs text-muted-foreground">{k.start}…</span>
								<span class="w-28 text-right text-xs text-muted-foreground">
									{k.lastRequest
										? `used ${new Date(k.lastRequest).toLocaleDateString()}`
										: 'never used'}
								</span>
								<form method="POST" action="?/revokeKey" use:enhance>
									<input type="hidden" name="keyId" value={k.id} />
									<Button type="submit" variant="ghost" size="sm">Revoke</Button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}

				<form method="POST" action="?/createKey" use:enhance class="mt-4 flex gap-2">
					<Input
						name="name"
						placeholder="Who uses it, e.g. Claude agent"
						required
						aria-label="Key name"
					/>
					<Button type="submit" variant="outline">New key</Button>
				</form>
			</section>
		{/if}
	{:else}
		<section>
			<h1 class="text-2xl font-semibold tracking-tight">No workspace yet</h1>
			<p class="mt-1 text-sm text-muted-foreground">Make one, or open an invite link.</p>
		</section>
	{/if}

	<section>
		<h2 class="text-sm font-medium text-muted-foreground">Your workspaces</h2>
		{#if others.length}
			<ul class="mt-3 divide-y border-y">
				{#each others as w (w.id)}
					<li class="flex items-center gap-3 py-2 text-sm">
						<span class="flex-1 truncate">{w.name}</span>
						<Badge variant="outline">{roleLabel(w.role)}</Badge>
						<form method="POST" action="?/switch" use:enhance>
							<input type="hidden" name="workspaceId" value={w.id} />
							<input type="hidden" name="back" value="/workspace" />
							<Button type="submit" variant="ghost" size="sm">Open</Button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
		<form method="POST" action="?/create" use:enhance class="mt-4 flex gap-2">
			<Input
				name="name"
				placeholder="New workspace name"
				required
				aria-label="New workspace name"
			/>
			<Button type="submit" variant="outline">Create</Button>
		</form>
		{#if data.workspace && data.role !== 'owner'}
			<form method="POST" action="?/leave" use:enhance class="mt-6">
				<Button type="submit" variant="ghost" size="sm" class="text-muted-foreground">
					Leave {data.workspace.name}
				</Button>
			</form>
		{/if}
	</section>

	{#if form?.error}<p class="text-sm text-destructive">{form.error}</p>{/if}
</div>
