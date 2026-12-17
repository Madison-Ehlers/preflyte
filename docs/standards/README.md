# Coding standards

How we write code in Preflyte. Short, opinionated, and specific to this stack (SvelteKit 3, Svelte 5,
Better Auth, drizzle + Postgres). Each rule says what to do; the sources say why.

| File                         | Covers                                                                     |
| ---------------------------- | -------------------------------------------------------------------------- |
| [dry.md](dry.md)             | When to share code and when to repeat it                                   |
| [svelte.md](svelte.md)       | Svelte 5 components: runes, props, events, snippets                        |
| [sveltekit.md](sveltekit.md) | Routes, load functions, form actions, API endpoints, state, errors         |
| [auth.md](auth.md)           | Sign-in, sessions, workspaces, roles, API keys, and where each check lives |

When a rule here and the code disagree, fix the code or change the rule in the same PR. Don't leave both.
