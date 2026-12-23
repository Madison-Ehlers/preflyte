// Which routes need what. Decided on SvelteKit's route id, never the raw pathname: encoded paths such as
// /%61pi/... can slip past string checks on the pathname (see docs/standards/auth.md).

/**
 * Anyone can open these: the home page and its rate-limited check and tip endpoints, the server for coding
 * agents (same limit), sign-in, health check.
 */
export const PUBLIC_ROUTES: ReadonlySet<string> = new Set([
	'/',
	'/login',
	'/api/health',
	'/api/check',
	'/api/tip',
	'/mcp'
]);

/** A signed-in person can open these before they belong to any workspace. */
export const NO_WORKSPACE_ROUTES: ReadonlySet<string> = new Set([
	'/workspace',
	'/invite/[id]',
	'/logout'
]);

export type Access = 'public' | 'signed-in' | 'workspace';

/**
 * What a route needs. A null id means no route matched (a static file, or a 404 SvelteKit will answer), so
 * there is nothing to protect.
 */
export function accessFor(routeId: string | null): Access {
	if (routeId === null || PUBLIC_ROUTES.has(routeId)) return 'public';
	if (NO_WORKSPACE_ROUTES.has(routeId)) return 'signed-in';
	return 'workspace';
}

/** Called by programs: takes API keys, and answers problems as JSON instead of redirecting. */
export const isApiRoute = (routeId: string | null) =>
	routeId === '/mcp' || (routeId?.startsWith('/api/') ?? false);
