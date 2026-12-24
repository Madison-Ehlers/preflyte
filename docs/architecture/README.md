# Preflyte architecture

Preflyte scores **flyte plans**: any work item an agent or person is about to start (tickets, prompts, product
asks, tasks, bugs, epics, milestones, sub-tasks) against a **definition of done that the
customer writes**. The goal is to have every item well scoped, with a specific and testable "done", before an
AI agent or a person starts on it.

| Doc                                                      | What it covers                                                                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [01-components.md](01-components.md)                     | The pieces we're building and what each one owns                                                                 |
| [02-scoring-flow.md](02-scoring-flow.md)                 | How a "score my items" request goes from the MCP client to JEV and into the database                             |
| [03-data-model.md](03-data-model.md)                     | Postgres tables                                                                                                  |
| [04-question-versioning.md](04-question-versioning.md)   | How definitions of done (question sets) are drafted, published and versioned                                     |
| [05-jev.md](05-jev.md)                                   | How we use JEV, the decision API that does the scoring                                                           |
| [06-decisions.md](06-decisions.md)                       | Decisions made so far, guesses to confirm, and open questions                                                    |
| [07-api-access.md](07-api-access.md)                     | Static API keys protecting the deployed app (v0, being replaced)                                                 |
| [08-users-and-workspaces.md](08-users-and-workspaces.md) | Google sign-in, workspaces, roles, invites and workspace API keys                                                |
| [09-agent-integrations.md](09-agent-integrations.md)     | Report: hooks, widgets, plugins and agents for Claude Code, Codex, Cursor, Claude and ChatGPT (mostly not built) |
| [10-mcp-server.md](10-mcp-server.md)                     | Checking a flyte plan from Claude Code, Codex, Cursor and other agents                                           |
| [11-check-experiment.md](11-check-experiment.md)         | Report: which check questions lead to better builds (3 new checks tested, nothing changed)                       |
| [12-value-test.md](12-value-test.md)                     | Report: is Preflyte worth it, counting the person's effort and the cost of redoing builds                        |
| [13-ask-first-test.md](13-ask-first-test.md)             | Report: does Preflyte beat telling an agent "ask me what's unclear before you build"                             |

## One-minute overview

```mermaid
flowchart LR
  user[Customer's AI client<br/>Claude, Cursor, ...] -- MCP --> mcp[Preflyte MCP server]
  mcp -- HTTPS --> api[Preflyte API<br/>SvelteKit server routes]
  web[Preflyte web app<br/>SvelteKit + shadcn-svelte] --> api
  api -- fetch item + parents --> tracker[(Tracker<br/>GitHub Issues first)]
  api -- state + questions --> jev[JEV decisions API]
  api --> db[(Postgres)]
```

1. The customer defines **done** in the web app as a set of questions (a _rubric_), starting from our library
   of well-worded questions. Each publish creates a new immutable **version**.
2. The customer connects Preflyte to their AI client over **MCP** and asks it to score their items.
3. The **API** fetches each item with its **parent chain** (epic, milestone, parent issue) so the scorer can
   judge an item in context, sends it to **JEV** with the questions of the pinned rubric version, and stores
   every answer linked to the question that produced it.
4. The result says which criteria passed, which failed, and why, per item.

## Repo layout

```
docs/architecture/   these docs
app/                 SvelteKit app: web UI + API + DB schema (Drizzle) + JEV client
app/compose.yaml     Postgres for local development (docker compose)
```
