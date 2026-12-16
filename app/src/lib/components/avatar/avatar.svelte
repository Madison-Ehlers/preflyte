<script lang="ts">
	import { cn } from '$lib/utils';

	type Props = { name: string; image?: string | null; class?: string };
	let { name, image = null, class: className }: Props = $props();
	const initial = $derived(name.trim().slice(0, 1).toUpperCase() || '?');
</script>

{#if image}
	<img src={image} alt="" class={cn('size-7 rounded-full', className)} />
{:else}
	<span
		aria-hidden="true"
		class={cn('grid size-7 place-items-center rounded-full bg-muted text-xs', className)}
	>
		{initial}
	</span>
{/if}
