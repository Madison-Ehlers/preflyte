import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_CHECKS } from '$lib/preflight';
import { checkQuestions, LIMITS } from './check';
import { serveMcp, type McpCaller } from './mcp';
import { MAX_PER_WINDOW } from './rate-limit';

const { jev, listRubrics, versionForScoring } = vi.hoisted(() => ({
	jev: vi.fn<(request: { model: string }) => Promise<unknown>>(),
	listRubrics: vi.fn(),
	versionForScoring: vi.fn()
}));
vi.mock('$app/env/private', () => ({ JEV_API_KEY: 'test', JEV_MODEL: 'm' }));
vi.mock('./db', () => ({ db: {} }));
vi.mock('./jev-client', () => ({ jev }));
vi.mock('./rubrics', async (original) => ({
	...(await original<typeof import('./rubrics')>()),
	listRubrics,
	versionForScoring
}));

const plan = 'Add CSV export\nDone when invoices.csv downloads';
type Result = {
	isError?: boolean;
	content: { text: string }[];
	structuredContent?: Record<string, unknown>;
};

async function rpc(caller: McpCaller, method: string, params: object) {
	const res = await serveMcp(
		new Request('http://localhost/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				'mcp-protocol-version': '2025-06-18'
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
		}),
		caller
	);
	const body = await res.text();
	const data = body.startsWith('{') ? body : body.match(/^data: (.+)$/m)![1];
	return (JSON.parse(data) as { result: Result & { tools: { name: string }[] } }).result;
}
const call = (caller: McpCaller, name: string, args: object) =>
	rpc(caller, 'tools/call', { name, arguments: args });

let n = 0;
const anyone = (): McpCaller => ({ address: `10.0.0.${n++}` });
const team = (): McpCaller => ({ workspaceId: `ws${n++}`, address: '10.1.1.1' });
const set = (id: string, name: string, published = true) => ({
	id,
	name,
	description: '',
	published: published ? {} : null
});

beforeEach(() => {
	vi.resetAllMocks();
	jev.mockResolvedValue({
		answers: {
			c0: { noul: 0.9 },
			c1: { noul: 0.9 },
			c2: { noul: 0.1 },
			c2_where: { choice: 'l1', probabilities: { l1: 0.8 } }
		}
	});
	versionForScoring.mockResolvedValue({
		questions: checkQuestions(STARTER_CHECKS),
		jevModel: 'pinned',
		passScore: 50
	});
});

describe('the server for coding agents', () => {
	it('offers its tools', async () => {
		const { tools } = await rpc(anyone(), 'tools/list', {});
		expect(tools.map((t) => t.name)).toEqual(['check_plan', 'list_check_sets']);
	});

	it('checks a plan without an account, and says what is missing', async () => {
		const r = await call(anyone(), 'check_plan', { plan });
		expect(r.structuredContent).toMatchObject({ passed: false, check_set: 'Starter check' });
		expect(r.content[0].text).toContain('Not cleared for takeoff yet.');
		expect(r.content[0].text).toContain('✗ Verifiable');
		expect(r.content[0].text).toContain("Don't guess the answers");
		expect(r.content[0].text).toContain('Closest line: "Done when invoices.csv downloads"');
		expect(listRubrics).not.toHaveBeenCalled();
	});

	it('clears a plan that passes, and still asks for a sign-off', async () => {
		jev.mockResolvedValue({ answers: { c0: { noul: 1 }, c1: { noul: 1 }, c2: { noul: 1 } } });
		const r = await call(anyone(), 'check_plan', { plan });
		expect(r.structuredContent).toMatchObject({ passed: true, score: 100 });
		expect(r.content[0].text).toContain('Cleared for takeoff ✈️');
		expect(r.content[0].text).toContain('wait for their sign-off');
		expect(r.structuredContent!.next_step).toContain('wait for their sign-off');
	});

	it("uses the workspace's oldest published check set, or the one asked for", async () => {
		// listRubrics gives the newest first.
		listRubrics.mockResolvedValue([
			set('new', 'Security'),
			set('old', 'Ours'),
			set('x', 'Draft', false)
		]);
		const caller = team();
		const byDefault = await call(caller, 'check_plan', { plan });
		expect(byDefault.structuredContent).toMatchObject({ check_set: 'Ours', pass_score: 50 });
		expect(versionForScoring).toHaveBeenLastCalledWith({}, caller.workspaceId, 'old');
		expect(jev.mock.lastCall![0].model).toBe('pinned');
		const chosen = await call(caller, 'check_plan', { plan, check_set: 'new' });
		expect(chosen.structuredContent).toMatchObject({ check_set: 'Security' });
		const listed = await call(caller, 'list_check_sets', {});
		expect(listed.structuredContent!.check_sets).toMatchObject([{ id: 'old' }, { id: 'new' }]);
	});

	it("refuses a check set that isn't the caller's", async () => {
		listRubrics.mockResolvedValue([set('mine', 'Ours')]);
		expect((await call(team(), 'check_plan', { plan, check_set: 'theirs' })).isError).toBe(true);
		expect((await call(anyone(), 'check_plan', { plan, check_set: 'mine' })).isError).toBe(true);
		expect(jev).not.toHaveBeenCalled();
	});

	it('refuses text that is empty or too long', async () => {
		for (const bad of ['  ', 'x'.repeat(LIMITS.plan + 1)])
			expect((await call(anyone(), 'check_plan', { plan: bad })).isError).toBe(true);
		expect(jev).not.toHaveBeenCalled();
	});

	it('limits how often one caller can check', async () => {
		const caller = anyone();
		for (let i = 0; i < MAX_PER_WINDOW; i++) await call(caller, 'check_plan', { plan });
		const r = await call(caller, 'check_plan', { plan });
		expect(r.content[0].text).toContain('Too many checks');
	});

	it('keeps unexpected errors vague', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		jev.mockRejectedValue(new Error('postgres://secret'));
		const r = await call(anyone(), 'check_plan', { plan });
		expect(r.isError).toBe(true);
		expect(r.content[0].text).not.toContain('secret');
	});
});
