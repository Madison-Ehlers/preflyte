import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Public liveness check for the host. Says nothing about keys or data. */
export const GET: RequestHandler = () => json({ ok: true });
