// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { Session } from '$lib/server/auth';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** The signed-in person, when the caller is a browser session. */
			user?: Session['user'];
			session?: Session['session'];
			/** The workspace this request acts on: the session's active one, or the API key's own. */
			workspaceId?: string;
			/** Role in that workspace. API keys act as admin. */
			role?: string;
			/** How the caller proved who they are. */
			via?: 'session' | 'api-key' | 'legacy-key';
			/** Name of the API key that authenticated this request. */
			apiKeyName?: string;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
