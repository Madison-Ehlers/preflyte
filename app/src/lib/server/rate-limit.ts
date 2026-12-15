// A small fixed-window limiter for public endpoints. Per server instance, so on a host with many instances
// the real limit is a multiple of this; it stops casual abuse, not a determined attacker.

const WINDOW_MS = 60_000;
export const MAX_PER_WINDOW = 20;

const hits = new Map<string, { start: number; count: number }>();

export function allow(client: string, now = Date.now()) {
	const h = hits.get(client);
	if (!h || now - h.start >= WINDOW_MS) {
		hits.set(client, { start: now, count: 1 });
		if (hits.size > 10_000)
			for (const [k, v] of hits) if (now - v.start >= WINDOW_MS) hits.delete(k);
		return true;
	}
	h.count++;
	return h.count <= MAX_PER_WINDOW;
}
