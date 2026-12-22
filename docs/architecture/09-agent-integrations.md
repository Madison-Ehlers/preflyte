# Preflyte inside coding agents

A report on how to put Preflyte where people already work: Claude Code, Codex, Cursor, Claude and ChatGPT.
Only the first server is built so far ([10-mcp-server.md](10-mcp-server.md)). Researched 22 December 2026; these tools change monthly, so recheck the linked docs
before starting each phase.

## The short version

**Build one Preflyte server, then dress it for each tool.** The server speaks MCP, the standard way AI tools
call outside services, and all of these tools support it. It does the checking, sign-in and settings. Each tool then
gets a thin plugin on top.

1. **There is no single widget that works everywhere.** One web widget (an "MCP App") covers Claude chat,
   ChatGPT, Cursor and VS Code. Claude Code doesn't show those, but it lets plugins draw their own panel, so it needs a second, small one.
2. **Pre-flight hooks work, and don't need an API key.** We tested this in Claude Code (see [What we tested](#what-we-tested)).
3. **We can be listed in all three plugin directories.** OpenAI's doesn't accept plugins with hooks, so its public
   listing would be checks on request, plus the widget.
4. **People should be able to try it before making an account.** Install, check a plan with the starter checks, then
   sign in with Google to get their team's checks.
5. **Cursor is now called Grok Build.** It was [renamed on 30 November](https://grok.com/news/cursor-is-now-grok-build)
   after SpaceX bought it. It is the same app, and its plugin files and marketplace address still say "cursor". This report says "Cursor".

**Recommended first release:** the server, sign-in, and a Claude Code plugin with a `/preflyte` command and a check
when a plan is ready. It proves the whole idea in one tool.

## What it should feel like

1. You find Preflyte in your tool's plugin list and press install.
2. You ask for work, or say "check this plan".
3. A small panel shows the score and one light per check.
4. If something is missing, it says what, with lines you can add in one click.
5. When it passes: **Cleared for takeoff ✈️**, and the agent starts.

```text
 Preflyte                                   62 / 100
 ● Done       "Export button shows for billing users"
 ● Bounded    "Out of scope: PDF export"
 ○ Verify     No line says how to test this
              + Add "API test covers empty and 10,000 rows"

 [ Add line and recheck ]   [ Start anyway ]   Edit checks ↗
```

## What each tool can do today

| Tool                            | Check on request | Automatic hook                  | Visual panel                                   | Dedicated agent        | Public directory              |
| ------------------------------- | ---------------- | ------------------------------- | ---------------------------------------------- | ---------------------- | ----------------------------- |
| Claude Code (terminal, desktop) | Yes              | Yes, can stop work              | Yes, our own panel (a "mod")                   | Yes, in the plugin     | Yes, hooks allowed            |
| Claude (web, desktop, phone)    | Yes              | No                              | Yes, web widget                                | No                     | Yes, same Anthropic directory |
| Codex (terminal, desktop)       | Yes              | Yes, after the person trusts it | Desktop: reported, unconfirmed. Terminal: text | Yes, as a project file | Yes, but without hooks        |
| ChatGPT (web, phone)            | Yes              | No                              | Web: yes. Phone: conflicting reports           | No                     | Yes, shared with Codex        |
| Cursor (Grok Build)             | Yes              | Yes, script only                | Yes, web widget                                | Yes, in the plugin     | Yes, must be open source      |
| VS Code (Copilot)               | Yes              | Yes, not studied in depth       | Yes, behind a setting                          | Yes, in the plugin     | Installs from a Git link      |

Sources: Claude [component support](https://claude.com/docs/plugins/platform-support.md) and
[mods](https://code.claude.com/docs/en/plugins/mods/overview); Codex [hooks](https://learn.chatgpt.com/docs/hooks.md)
and [plugins](https://learn.chatgpt.com/docs/plugins); Cursor
[hooks](https://docs.grok.com/build/agents-window/hooks), [plugins](https://docs.grok.com/build/agents-window/plugins)
and [MCP](https://docs.grok.com/build/agents-window/mcp);
[VS Code plugins](https://code.visualstudio.com/docs/agent-customization/agent-plugins.md);
[widget support by app](https://www.mcpbundles.com/guides/mcp-apps-host-compatibility) (third party, October 2026).

## The options

### 1. A skill plus the server (the base for everything)

A skill is a short instruction file that teaches the agent when and how to use Preflyte. It covers "check this
plan" and "check issue 42 before you start". The agent can read the ticket with its own GitHub or Linear access and pass us the text,
so we don't have to build tracker connections first.

- **For:** works in every tool here. Skills and MCP servers are the two parts covered by
  [Agent Plugins 1.0](https://vercel.com/blog/introducing-agent-plugins), a shared format backed by OpenAI, Cursor, GitHub and VS Code.
- **Against:** the agent decides when to use it, so it can forget.

### 2. Pre-flight hooks (the reliable part)

A hook runs every time, whatever the agent decides. There are two useful moments:

| Moment               | What gets checked                  | Verdict                                                                                     |
| -------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------- |
| **A plan is ready**  | The agent's plan, before it starts | Best default. It happens once per task, and it is always a real flyte plan.                 |
| **A prompt is sent** | Whatever the person typed          | Optional. Most prompts are "yes" or "try again", so checking all of them would be annoying. |

- **Claude Code:** a hook can call our server directly and [stop a prompt or a tool call](https://code.claude.com/docs/en/hooks).
  The plan check would hook the step where Claude asks for approval to start.
- **Codex:** can also call our server directly. People must review and trust each hook first, and again whenever it changes.
  We found no "plan is ready" moment in its docs, so Codex would get the prompt check.
- **Cursor:** can stop a prompt and show a message, but plugin hooks must be scripts, so we would ship a small one.
  It can't quietly pass advice to the agent at that moment.
- **Claude and ChatGPT chat:** no hooks. The skill and widget do the job there.

**If Preflyte is down, work carries on.** That is how these tools behave by default, and we should keep it. Claude Code
lets a team choose "stop work if the check can't run", which suits strict teams later.

**Privacy:** a prompt hook sends every prompt to our server, including ones that aren't plans and may contain secrets. That is another reason to make it
opt-in. In Claude Code, the panel's code can filter on the person's machine first, so short replies never leave it.

### 3. The visual widget

**A. One web widget (MCP App).** We write one small web page, and Claude, ChatGPT, Cursor and VS Code show it inside
the conversation. Its buttons can call our server again, for example to recheck. Both
[Claude](https://claude.com/docs/connectors/building/mcp-apps/getting-started) and
[ChatGPT](https://developers.openai.com/plugins/build/chatgpt-ui) use this standard.

**B. A Claude Code panel (a mod).** Claude Code [shows web widgets as plain text](https://claude.com/docs/connectors/building/mcp-apps/quickstart),
but a plugin can draw [its own panel with buttons](https://code.claude.com/docs/en/plugins/mods/interface). It works in the
terminal, the desktop app and the VS Code extension. A mod can also hold a prompt, ask "start anyway?" and use the server
connection the person already signed in to. The cost is that a mod runs with full access to the person's computer, so ours must be tiny and
easy to read.

**C. Text and a link.** Everywhere else we return a short text result and a link to the full result on preflyte.app. This is also the fallback when a panel can't show.

### 4. Dedicated pre-flight agents

A dedicated agent has one job: get a plan ready before anyone builds it. **It should investigate, not grade.** Preflyte still gives the
score, so everyone gets the same answer.

It reads the ticket, its parent and the relevant code, runs the checks, drafts the missing lines from what it found, and
hands back an improved plan. Our tips today suggest plausible specifics; this agent could suggest real ones, such as the actual test file.

| Where                                                                                    | How it works                                                                                   | Verdict                                                       |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **[Claude Code](https://code.claude.com/docs/en/sub-agents)**                            | Ships in the plugin. Called by name, or picked by Claude.                                      | Do this in phase 2                                            |
| **[Cursor](https://docs.grok.com/build/agents-window/reference/plugins)**                | Ships in the plugin.                                                                           | Reuse the Claude Code one                                     |
| **[Codex](https://learn.chatgpt.com/docs/agent-configuration/subagents.md)**             | A file in the project. The docs don't say a plugin can include it.                             | Offer a file to copy                                          |
| **[Linear](https://linear.app/developers/agents.md)**                                    | "Preflyte" appears as a teammate. Mention it or delegate an issue to it, and it replies there. | Best later step. It catches work before any coding tool opens |
| **[Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview)** | We host the agent and pay for its runs. In beta.                                               | One way to power Linear or a nightly backlog check            |

Limits: in Claude Code this kind of agent can't ask the person questions itself, so the main conversation asks them.
It should have read-only tools. It is also slower and uses more of the person's plan than a check, so it should run only when a check fails or someone asks.

### 5. Other routes, and why they wait

- **A command-line tool** would cover any agent and automated builds, but it's another thing to install and update.
- **A GitHub check on issues** suits teams, but it's outside the coding tool.
- **Asking people to paste an API key** works today. It is harder to set up, and our keys currently act as workspace admins.

## Accounts and connecting

| Step                  | What the person does                                     | What they get                                |
| --------------------- | -------------------------------------------------------- | -------------------------------------------- |
| **1. Try it**         | Installs. No account.                                    | The three starter checks, with a daily limit |
| **2. Connect**        | Presses Connect, signs in with Google, picks a workspace | Their own or their team's checks             |
| **3. Bring the team** | Invites people, as today                                 | Everyone is checked the same way             |

- **Sign-up is part of connecting.** Today, a first Google sign-in already creates a workspace with a published
  "Starter check". The connect flow can reuse that, so there's no separate sign-up form.
- **Connecting must ask which workspace.** People can belong to several. Each connection should be tied to one, and removing someone from the workspace must end it.
- **Sign-in is only asked for when needed.** Claude supports
  [using some features first and signing in later](https://claude.com/docs/connectors/building/lazy-authentication.md).
  OpenAI's format also allows mixed sign-in. In a terminal the person has to start sign-in themselves, so our message must say how.
- **A connection should do less than an admin.** Let it run checks and draft new ones. Publishing stays on the website.

## Settings

One new **Connections** page in Preflyte, with an install button per tool, the list of connected tools, and these settings:

| Setting                | Options                                                               | Default              | Who sets it     |
| ---------------------- | --------------------------------------------------------------------- | -------------------- | --------------- |
| **Which checks**       | Any published check set                                               | Starter check        | Workspace admin |
| **When to check**      | When asked · When a plan is ready · Every prompt that looks like work | When a plan is ready | Workspace admin |
| **If it doesn't pass** | Tell me · Ask me · Stop                                               | Tell me              | Workspace admin |
| **Keep results**       | Score only · Score and text · Nothing                                 | Score only           | Workspace admin |

Settings live on our server, so a change reaches everyone without a plugin update. **Stop** always offers "Start anyway".
Tools without hooks can only check when asked, and the page should say so.

### Changing individual checks

- **On the website (the full editor):** wording, weight, pass mark, required or not, versions. This exists today.
- **From the panel:** each check has an "Edit" link straight to it on the website.
- **From the conversation:** "Add a check that every plan names a rollback step" creates a **draft**. An admin publishes it on the website, so an
  agent can never loosen the rules it is judged by.
- **For one task:** "Start anyway" skips once and changes nothing.

Different checks per repository will come up. It needs a small file in the repository, and is best left until someone asks.

## Getting listed

| Directory                                                                              | What we submit                           | What they require                                                                                                                |
| -------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **[Anthropic](https://claude.com/docs/directory/publish)** (Claude, Claude Code)       | Two listings: the plugin, and the server | A paid Claude plan, public GitHub repository, README, licence, privacy policy, test account, 3 to 5 widget screenshots           |
| **[OpenAI](https://developers.openai.com/plugins/deploy/submission)** (ChatGPT, Codex) | One zip file, with **no hooks**          | Verified identity, privacy policy, terms, support page, demo video, eight test cases, a test account with no extra sign-in steps |
| **[Cursor](https://docs.grok.com/build/agents-window/plugins)**                        | A public Git repository                  | Open source. A person reviews every version                                                                                      |

- **We don't have to wait for approval.** Claude Code and Codex can install straight from our own Git repository, and
  Cursor can for paid teams. For Codex, that is also the only way to deliver hooks.
- **Use a separate public repository**, such as `preflyte-plugin`. The app stays private, and Anthropic's checks are
  [simpler for a plugin at the top of its own repository](https://claude.com/docs/plugins/pre-submission-checklist.md).
- **The README must say exactly what is sent to Preflyte.** Anthropic rejects plugins that send data without saying so.

## What we must build or fix first

| Gap today                                                      | Why it matters                                                                                                                                                                           |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No MCP server                                                  | Everything depends on it. Scoring already exists, so it stays thin.                                                                                                                      |
| Agents can't sign in to Preflyte                               | Better Auth, which we use, has [an add-on for this](https://better-auth.com/docs/plugins/mcp). It needs a small version bump (1.7.30 to 1.7.31), new database tables and a consent page. |
| No default check set per workspace                             | A call that names none gets our demo checks, not the team's.                                                                                                                             |
| Public limits count by internet address, separately per server | Everyone using Claude chat reaches us from Anthropic's addresses, so they would share one limit. We need a shared limit that ends in "sign in to continue".                              |
| Text over 6,000 characters is refused on the public check      | Agent plans can be longer.                                                                                                                                                               |
| `/api/score` stores the full text                              | Hooks need a "score only" choice.                                                                                                                                                        |
| No privacy policy, terms or support page                       | The directories ask for them.                                                                                                                                                            |
| Google is the only sign-in                                     | Reviewers need a test account that isn't stopped by extra Google verification.                                                                                                           |

## Suggested order

| Phase                          | What ships                                                                                                               | Done when                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| **1. Prove it in Claude Code** | Server, sign-in, default checks, shared limit. Plugin with `/preflyte` and the plan check, installed from our repository | A new person installs, checks a plan without an account, signs in, and gets their team's checks |
| **2. Make it visible**         | Claude Code panel, web widget, Connections page, dedicated agent                                                         | A failing plan can be fixed and rechecked without leaving the tool                              |
| **3. Get listed**              | Policy pages, reviewer account, Anthropic then OpenAI submissions                                                        | Searching "Preflyte" finds it in Claude, ChatGPT and Codex                                      |
| **4. Widen**                   | Cursor plugin and script hook, Codex hooks from our repository, Linear agent                                             | The same plan gets the same verdict in every tool                                               |

Phase 1 is about four pull requests: server, sign-in, workspace defaults and limits, then the plugin.

**We are not alone.** A free Claude Code plugin, [Prompt Improver](https://github.com/severity1/claude-code-prompt-improver)
(about 2,000 GitHub stars), already nudges people about vague prompts. Its judge is the agent itself. Our difference is a team's own checks, one consistent score, and the same
answer in every tool.

## Decisions for Madison

Madison approved all five recommendations on 22 December 2026.

1. **What happens when a plan doesn't pass?** Recommended: tell the person and let them continue. Teams can turn on Stop.
2. **Can people try it with no account?** Recommended: yes, with a daily limit. We pay for those checks.
3. **What do we keep?** Recommended: the score, not the text, unless a team chooses otherwise.
4. **Is a public, open-source plugin repository OK?** Recommended: yes. Anthropic and Cursor listings need it, and the app stays private.
5. **Which tool comes second?** Recommended: ChatGPT and Codex, because one listing covers both.

## What we tested

In Claude Code 2.1.355 we made a throwaway plugin with a stand-in Preflyte server on the same machine. The hook sent the prompt "make the dashboard better" to the server, which refused it. Claude
Code stopped the prompt, showed our reason, and used no AI credits. No API key was involved.

The stand-in always said no. We did not test real scoring, sign-in or passing advice to the agent.

**Speed:** the four scores stored in production took 0.09 seconds typically and 0.12 at most. That is a tiny sample and leaves out
network time, so measure it again in phase 1.

**Still to prove in a prototype:**

- That the "plan is ready" hook receives the full plan text in Claude Code.
- Whether Codex desktop shows our widget. The only evidence we found is
  [another project's compatibility notes](https://github.com/MCPJam/inspector/pull/4953).
- Whether ChatGPT on phones shows it.
- That sign-in works from all of the tools. They don't all identify themselves the same way, and Cursor's docs describe an older method
  that our add-on leaves off by default.
