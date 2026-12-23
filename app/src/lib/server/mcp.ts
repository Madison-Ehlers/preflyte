// The Preflyte server for coding agents (Claude Code, Codex, Cursor, web apps), over MCP at POST /mcp.
// Works with no account (the starter checks) or with a workspace API key (that workspace's checks).
// Nothing is stored. See docs/architecture/10-mcp-server.md.

import { createMcpHandler, McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { JEV_API_KEY, JEV_MODEL } from '$app/env/private';
import { fromQuestions, PASS_SCORE, STARTER_CHECKS } from '$lib/preflight';
import {
	buildCheckRequest,
	checkQuestions,
	LIMITS,
	readCheckResponse,
	type TryQuestion
} from './check';
import { db } from './db';
import { JevError } from './jev';
import { jev } from './jev-client';
import { allow } from './rate-limit';
import { listRubrics, RubricError, versionForScoring } from './rubrics';
import { STARTER_CHECK_NAME } from './starter';

/** Who is calling. `workspaceId` is absent without an account. */
export type McpCaller = { workspaceId?: string; address: string };

const INSTRUCTIONS = `Preflyte checks that a flyte plan (a ticket, prompt, task, bug, product ask or implementation plan) is well scoped, with a testable definition of done, before anyone starts it.
Call check_plan before starting work of any size, or when the person asks for a pre-flyte check. A person signs off on every flyte plan before work starts. Passing the checks is not a sign-off, and a pass doesn't mean the facts are right: only the person knows that. Don't change the plan to get a pass without showing them what changed.`;

/** Said with every result, because some tools show the agent only the structured part. */
const NEXT_STEP = {
	passed:
		'Show the person the full plan and wait for their sign-off before starting. Point out anything you added that they did not say.',
	failed:
		"Ask the person about each failing check. Don't guess the answers. Then check again, or carry on if they say so."
};

const checkSetShape = z.object({ id: z.string(), name: z.string(), description: z.string() });

const planResultShape = z.object({
	passed: z.boolean(),
	score: z.number(),
	pass_score: z.number(),
	check_set: z.string(),
	next_step: z.string(),
	checks: z.array(
		z.object({
			name: z.string(),
			question: z.string(),
			passed: z.boolean(),
			required: z.boolean(),
			closest_line: z.string().nullable()
		})
	)
});
export type PlanResult = z.infer<typeof planResultShape>;

/** The published check sets an agent can use, oldest first: the first one is the default. */
async function checkSets(workspaceId: string) {
	const sets = await listRubrics(db, workspaceId);
	return sets.filter((s) => s.published).reverse();
}

async function questionsFor({ workspaceId }: McpCaller, checkSet?: string) {
	if (!workspaceId) {
		if (checkSet)
			throw new RubricError('Choosing a check set needs a workspace API key. Leave check_set out.');
		return {
			name: STARTER_CHECK_NAME,
			questions: checkQuestions(STARTER_CHECKS),
			model: JEV_MODEL,
			passScore: PASS_SCORE
		};
	}
	const sets = await checkSets(workspaceId);
	const set = checkSet ? sets.find((s) => s.id === checkSet) : sets[0];
	if (!set)
		throw new RubricError(
			checkSet
				? 'No published check set with that id. Call list_check_sets to see them.'
				: 'This workspace has no published checks yet. Publish one in Preflyte first.'
		);
	const version = await versionForScoring(db, workspaceId, set.id);
	if (!version.questions.length) throw new RubricError('This check set has no questions yet.');
	return {
		name: set.name,
		questions: version.questions as unknown as TryQuestion[],
		model: version.jevModel,
		passScore: version.passScore
	};
}

async function checkPlan(caller: McpCaller, plan: string, checkSet?: string): Promise<PlanResult> {
	if (!allow(`mcp:${caller.workspaceId ?? caller.address}`))
		throw new RubricError('Too many checks. Wait a minute and try again.');
	if (!JEV_API_KEY) throw new RubricError('Scoring is not set up on this server yet.');
	const { name, questions, model, passScore } = await questionsFor(caller, checkSet);
	const response = await jev(buildCheckRequest(plan, questions, model));
	const result = readCheckResponse(plan, questions, response, passScore);
	const defs = fromQuestions(questions);
	return {
		passed: result.passed,
		score: result.score,
		pass_score: passScore,
		check_set: name,
		next_step: result.passed ? NEXT_STEP.passed : NEXT_STEP.failed,
		checks: result.checks.map((c, i) => ({
			name: defs[i].label,
			question: defs[i].question,
			passed: c.passed,
			required: defs[i].required,
			closest_line: c.evidence[0] ? plan.slice(c.evidence[0].start, c.evidence[0].end) : null
		}))
	};
}

/** What the agent reads, and what tools without a visual panel show the person. */
export function planText(r: PlanResult) {
	const lines = [
		r.passed ? 'Cleared for takeoff ✈️' : 'Not cleared for takeoff yet.',
		`Score ${r.score} of 100 (needs ${r.pass_score}). Checks: ${r.check_set}.`,
		''
	];
	for (const c of r.checks) {
		lines.push(
			`${c.passed ? '✓' : '✗'} ${c.name}${c.required ? '' : ' (optional)'}: ${c.question}`
		);
		if (!c.passed && c.closest_line) lines.push(`  Closest line: "${c.closest_line}"`);
	}
	lines.push('', `Next: ${r.next_step}`);
	return lines.join('\n');
}

/** Known problems reach the agent as they are; anything else is logged and kept vague. */
async function answer(fn: () => Promise<CallToolResult>): Promise<CallToolResult> {
	try {
		return await fn();
	} catch (e) {
		const known = e instanceof RubricError || e instanceof JevError;
		if (!known) console.error('mcp: tool failed', e);
		const text = known
			? e.message
			: 'Something went wrong in Preflyte. Carry on without the check.';
		return { isError: true, content: [{ type: 'text', text }] };
	}
}

const READ_ONLY = { readOnlyHint: true, destructiveHint: false };

export function preflyteServer(caller: McpCaller) {
	const server = new McpServer(
		{ name: 'preflyte', title: 'Preflyte', version: '1.0.0' },
		{ instructions: INSTRUCTIONS }
	);

	server.registerTool(
		'check_plan',
		{
			title: 'Check a flyte plan',
			description:
				'Check whether a ticket, prompt, task or implementation plan is ready to start: well scoped, with a testable definition of done. Returns a score and which checks pass. The text is scored and not stored.',
			inputSchema: z.object({
				plan: z
					.string()
					.trim()
					.min(1)
					.max(LIMITS.plan)
					.describe('The full text to check, exactly as written. Do not summarize or improve it.'),
				check_set: z
					.string()
					.optional()
					.describe('Id from list_check_sets. Leave out for the default checks.')
			}),
			outputSchema: planResultShape,
			// Scoring happens in an outside service, and the same text can score slightly differently.
			annotations: { ...READ_ONLY, openWorldHint: true }
		},
		({ plan, check_set }) =>
			answer(async () => {
				const result = await checkPlan(caller, plan, check_set);
				return {
					content: [{ type: 'text', text: planText(result) }],
					structuredContent: result
				};
			})
	);

	server.registerTool(
		'list_check_sets',
		{
			title: 'List check sets',
			description: 'List the check sets check_plan can use. The first one is the default.',
			inputSchema: z.object({}),
			outputSchema: z.object({ check_sets: z.array(checkSetShape) }),
			annotations: { ...READ_ONLY, openWorldHint: false }
		},
		() =>
			answer(async () => {
				if (!caller.workspaceId)
					return {
						content: [
							{
								type: 'text',
								text: `${STARTER_CHECK_NAME}, the only one without a workspace API key. Call check_plan without check_set.`
							}
						],
						structuredContent: { check_sets: [] }
					};
				const check_sets = (await checkSets(caller.workspaceId)).map(
					({ id, name, description }) => ({ id, name, description })
				);
				return {
					content: [
						{
							type: 'text',
							text:
								check_sets.map((s) => `${s.name} (${s.id})`).join('\n') ||
								'No published check sets yet.'
						}
					],
					structuredContent: { check_sets }
				};
			})
	);

	return server;
}

export const serveMcp = (request: Request, caller: McpCaller) =>
	// The tools never change while an agent is connected, so there is nothing to subscribe to.
	createMcpHandler(() => preflyteServer(caller), { maxSubscriptions: 0 }).fetch(request);
