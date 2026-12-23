# The server for coding agents

`POST /mcp` lets Claude Code, Codex, Cursor and other tools that speak MCP check a flyte plan with Preflyte.
The code is `app/src/lib/server/mcp.ts`.

## Connect it

```bash
# No account: the three starter checks
claude mcp add --transport http preflyte https://www.preflyte.app/mcp

# Your workspace's checks: make an API key on the workspace page
claude mcp add --transport http preflyte https://www.preflyte.app/mcp --header "Authorization: Bearer $PREFLYTE_KEY"
```

Then ask: "Check this plan with Preflyte."

## Tools

| Tool              | Input                        | Output                                                                                       |
| ----------------- | ---------------------------- | -------------------------------------------------------------------------------------------- |
| `check_plan`      | `plan`, optional `check_set` | Cleared or not, the score, and per check: passed, its question, the closest line in the text |
| `list_check_sets` | none                         | The workspace's published check sets. The first (oldest) is the default                      |

## How it behaves

- **It tells, it doesn't block.** The agent asks the person about what is missing; they answer or carry on.
- **A person signs off.** Every result ends with a next step: on a pass, show the person the plan and wait for
  their sign-off; on a fail, ask them and don't guess. This is an instruction the agent should follow, not a lock.
- **No tips tool.** The agent knows the project, so it can ask the right question, at no Claude cost for us.
- **Nothing is stored.** `/api/score` is still the way to keep a result.
- **Who is calling** is decided in `hooks.server.ts`, as for `/api/*`, except that cookies are ignored. A wrong
  key is a `401`, never a quiet switch to the starter checks.
- **Limits:** 24,000 characters a plan, 60 checks a minute per workspace, or per address without an account.
  The count is kept per server instance, so it only stops casual abuse.

## Not here yet

- A sign-off Preflyte can enforce or record: who approved which version of the plan. That needs sign-in, plus a
  hook in the plugin to hold the agent until then.
- Any count of checks, passes or sign-offs, so we can't yet measure real use.
- The closest line for text past the first 60 lines. Scoring still reads the whole plan.
- Signing in from the tool, instead of pasting an API key.
- Choosing the default check set.
- A shared daily limit for people without an account. Claude's web app sends everyone from the same few
  addresses, so until then its users share one limit.
