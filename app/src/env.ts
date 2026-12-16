import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (fallback?: string) => (value: string | undefined) => value || fallback;

export const variables = defineEnvVars({
	DATABASE_URL: {
		description:
			'The database connection string. Checked when the server first touches the database.',
		schema: optional()
	},
	API_KEYS: {
		description:
			'Legacy static API keys, comma separated, each as name:key. They act on the workspace named by LEGACY_KEYS_WORKSPACE. Being replaced by workspace API keys made in the app; leave empty once those are in use.',
		schema: optional()
	},
	LEGACY_KEYS_WORKSPACE: {
		description: 'Slug of the workspace that the legacy API_KEYS act on.',
		schema: optional('default')
	},
	BETTER_AUTH_SECRET: {
		description:
			'Secret that signs sessions (32+ random characters; `npm run keys:new` makes one). Required in production.',
		schema: optional()
	},
	BETTER_AUTH_URL: {
		description:
			'Public URL of this deployment, e.g. https://preflyte.vercel.app. Google sends people back here after sign-in. Defaults to the URL of the request.',
		schema: optional()
	},
	GOOGLE_CLIENT_ID: {
		description:
			'Client ID of the Google OAuth client (web application) used for "Continue with Google".',
		schema: optional()
	},
	GOOGLE_CLIENT_SECRET: {
		description: 'Client secret of that Google OAuth client.',
		schema: optional()
	},
	INITIAL_OWNER_EMAILS: {
		description:
			'Comma-separated emails. When someone with one of these emails first signs in, they become an owner of the LEGACY_KEYS_WORKSPACE workspace, which holds the checks made before sign-in existed.',
		schema: optional()
	},
	JEV_API_KEY: {
		description: 'API key for the JEV decisions API. Needed to score items.',
		schema: optional()
	},
	JEV_BASE_URL: {
		description: 'Base URL of the JEV decisions API.',
		schema: optional('https://api.typesafe.ai/v1')
	},
	JEV_PATH: {
		description:
			'Path of the JEV endpoint under JEV_BASE_URL: /systemone for TypeSafe direct, /decisions for OpenRouter.',
		schema: optional('/systemone')
	},
	JEV_MODEL: {
		description: 'JEV release pinned by new rubric versions.',
		schema: optional('jev-1.14.0')
	}
});
