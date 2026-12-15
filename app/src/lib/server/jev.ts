// Client for the JEV decisions API (TypeSafe Jev). See docs/architecture/05-jev.md.

import type { JevQuestion } from '$lib/jev-types';

export type JevAnswer = {
	noul?: number;
	choice?: string;
	score?: number;
	confidence?: number;
	probabilities?: Record<string, number> | number[];
	legend?: unknown;
};

export type JevRequest = {
	model: string;
	state: unknown;
	questions: Record<string, JevQuestion>;
};

export type JevResponse = {
	model: string;
	answers: Record<string, JevAnswer>;
	usage?: { input_tokens?: number; output_tokens?: number };
};

export type JevCaller = (request: JevRequest) => Promise<JevResponse>;

export class JevError extends Error {
	constructor(
		message: string,
		readonly status?: number
	) {
		super(message);
	}
}

const RETRYABLE = new Set([429, 529, 503]);

export function createJevClient(opts: {
	apiKey?: string;
	baseUrl: string;
	/** Endpoint under baseUrl. TypeSafe direct is /systemone; OpenRouter is /decisions. */
	path?: string;
	fetch?: typeof fetch;
	maxAttempts?: number;
	/** Per-attempt timeout. */
	timeoutMs?: number;
	sleep?: (ms: number) => Promise<void>;
}): JevCaller {
	const doFetch = opts.fetch ?? fetch;
	const maxAttempts = opts.maxAttempts ?? 3;
	const timeoutMs = opts.timeoutMs ?? 60_000;
	const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
	const path = (opts.path ?? '/systemone').replace(/^\/*/, '/');
	const url = opts.baseUrl.replace(/\/+$/, '') + path;

	return async (request) => {
		if (!opts.apiKey)
			throw new JevError('Scoring is not set up on this server (no scoring API key).');
		for (let attempt = 1; ; attempt++) {
			let res: Response;
			try {
				res = await doFetch(url, {
					method: 'POST',
					headers: { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' },
					body: JSON.stringify(request),
					signal: AbortSignal.timeout(timeoutMs)
				});
			} catch (e) {
				// Network failure or timeout: report it as a JEV problem (502), not a crash (500).
				const reason = e instanceof Error ? e.message : String(e);
				if (attempt < maxAttempts) {
					await sleep(500 * 2 ** attempt);
					continue;
				}
				throw new JevError(`Could not reach the scoring service: ${reason}`);
			}
			if (res.ok) {
				const data = (await res.json()) as JevResponse;
				if (!data?.answers) throw new JevError('The scoring service returned no answers.');
				return data;
			}
			if (RETRYABLE.has(res.status) && attempt < maxAttempts) {
				const retryAfter = Number(res.headers.get('retry-after'));
				await sleep(
					Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt
				);
				continue;
			}
			// The upstream body names the provider; keep it in the server log, not in the response.
			const text = await res.text().catch(() => '');
			console.error(`[scoring] upstream ${res.status}: ${text.slice(0, 300)}`);
			throw new JevError(`The scoring service returned ${res.status}.`, res.status);
		}
	};
}
