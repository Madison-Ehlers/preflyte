import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Which API key you are using: a quick way to check a key works. */
export const GET: RequestHandler = ({ locals }) => json({ key: locals.apiKeyName ?? null });
