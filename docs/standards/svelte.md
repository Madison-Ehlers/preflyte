# Svelte 5 components

Runes mode is on for the whole app (`vite.config.ts`). Write runes only; no legacy syntax.

## State

1. `$state` only for values that should re-render when they change. `$state.raw` for big objects you replace
   rather than mutate (API responses).
2. **Compute with `$derived`, never by assigning inside `$effect`.** Use `$derived.by(() => …)` for multi-line
   logic.
3. **Avoid `$effect`.** Reach for, in order: `$derived`, an event handler, a function binding, `{@attach}`
   for third-party DOM libraries, `<svelte:window>` / `<svelte:document>` for global listeners. An effect that
   writes state is a bug waiting to loop. Never guard an effect with `browser`; effects don't run on the server.
4. Debug with `$inspect` / `$inspect.trace()`, not `console.log` in effects.

## Props

5. `let { a, b = 1, children }: Props = $props();` with an explicit type (`PageProps`, `LayoutProps`, or a
   local `type Props`).
6. **Props change.** Anything computed from a prop is `$derived`, or it goes stale when SvelteKit reuses the
   component on navigation.
7. Pass state down. Children never reach up into a parent's state; they get a callback prop.

## Templates

8. Events are attributes: `onclick={…}`, not `on:click`. Spread and shorthand (`{onclick}`) are fine.
9. **Keyed `{#each}` always**, keyed by a stable id, never the index: `{#each items as item (item.id)}`.
10. Snippets and `{@render}` instead of slots. A snippet used in one component stays in that component.
    Markup repeated across files becomes a component in `$lib/components/`.
11. Classes: clsx-style arrays/objects in `class={…}`; merge with `cn()` from `$lib/utils`.
12. Styling children: CSS custom properties (`style:--x={…}`, `var(--x)`). `:global` only for library markup.
13. `{#key}` sparingly: it remounts everything inside.

## Shared state

14. Share client state through context (`createContext` for type safety), not module-level `$state`: on the
    server a module is shared by every request (see [sveltekit.md](sveltekit.md)).
15. Reactive classes with `$state` fields instead of stores. Don't import from `$app/stores` (removed in
    SvelteKit 3); use `$app/state`.

## Accessibility and copy

16. Every input has a label or `aria-label`; icon-only buttons have text for screen readers (`sr-only`).
17. UI copy is short and plain (see the UI notes in the project): "Build your own checks", never jargon or
    vendor names.

## Sources

- Svelte best practices: <https://svelte.dev/docs/svelte/best-practices>
- SvelteKit state management: <https://svelte.dev/docs/kit/state-management>
