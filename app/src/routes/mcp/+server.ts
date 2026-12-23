import { serveMcp } from '$lib/server/mcp';
import type { RequestHandler } from './$types';

/**
 * Preflyte for coding agents. Public like POST /api/check, and limited the same way; a workspace API key
 * switches it to that workspace's checks. The tools are in src/lib/server/mcp.ts.
 */
export const POST: RequestHandler = ({ request, locals, getClientAddress }) =>
	serveMcp(request, { workspaceId: locals.workspaceId, address: getClientAddress() });
