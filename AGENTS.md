# Working on Preflyte

Preflyte checks that flight plans (tickets, prompts, product asks, tasks, bugs) are ready (well scoped, with a testable definition of done) before an agent or a
person starts them. The app is in `app/` (SvelteKit 3, Svelte 5, Better Auth, drizzle + Postgres on Neon,
deployed on Vercel). Architecture is in `docs/architecture/`.

## Read before writing code

The standards in `docs/standards/` are the rules for code in this repo. Read the ones that apply:

- `docs/standards/dry.md`: one home per fact; rule of three; prefer duplication over the wrong abstraction.
- `docs/standards/svelte.md`: runes only, `$derived` over `$effect`, keyed each, snippets, context.
- `docs/standards/sveltekit.md`: load reads, form actions write, `handle()` / `formAction()` for errors,
  env in `src/env.ts`, schema changes via `app/sql/`.
- `docs/standards/auth.md`: hooks authenticate, guards authorize every load/action/endpoint, permissions
  from `src/lib/roles.ts`, workspace isolation.

## Keep it small (ponytail)

Write code the [ponytail](https://github.com/DietrichGebert/ponytail) way: the smallest change that fully
solves the task, reuse before you add, no code "for later". The skills are in `.claude/skills/` (MIT, v5.4.0):
`ponytail` for every coding task, `ponytail-review` before a PR, `ponytail-audit` for a whole-repo pass,
`ponytail-debt` to list `shortcut:` comments. Where ponytail and `docs/standards/` disagree, the standards win.

## Commands (run in `app/`)

```bash
npm run check            # types (svelte-check)
npm run lint             # prettier + eslint
npm test                 # unit tests
npm run test:db          # + Postgres tests against a *_test database
npm run build
```

## Conventions

- Branch from `dev`; PRs target `dev`. `main` is production.
- Schema changes ship as SQL in `app/sql/` and are applied to the Neon `dev` and `production` branches.
- UI copy is short and plain. Say "checks", not "rubrics", and "flight plans", not "tickets", to people.
- Update the relevant `docs/` file in the same PR as the code it describes.
