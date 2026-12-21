import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => value || undefined;
/** Typed as always set, so callers need no fallback of their own. */
const withDefault = (fallback: string) => (value: string | undefined) => value || fallback;

export const variables = defineEnvVars({
	DATABASE_URL: {
		description:
			'The database connection string. Checked when the server first touches the database.',
		schema: optional
	},
	API_KEYS: {
		description:
			'Legacy static API keys, comma separated, each as name:key. They act on the workspace of the first INITIAL_OWNER_EMAILS person to sign in. Being replaced by workspace API keys made in the app; leave empty once those are in use.',
		schema: optional
	},
	BETTER_AUTH_SECRET: {
		description:
			'Secret that signs sessions (32+ random characters; `npm run keys:new` makes one). Required in production.',
		schema: optional
	},
	BETTER_AUTH_URL: {
		description:
			'Public URL of this deployment, e.g. https://preflyte.vercel.app. Google sends people back here after sign-in. Defaults to the URL of the request.',
		schema: optional
	},
	GOOGLE_CLIENT_ID: {
		description:
			'Client ID of the Google OAuth client (web application) used for "Continue with Google".',
		schema: optional
	},
	GOOGLE_CLIENT_SECRET: {
		description: 'Client secret of that Google OAuth client.',
		schema: optional
	},
	INITIAL_OWNER_EMAILS: {
		description:
			'Comma-separated emails. The legacy API_KEYS act on the oldest workspace owned by one of these people (usually their own, made at first sign-in).',
		schema: optional
	},
	ANTHROPIC_API_KEY: {
		description: 'Claude API key. Needed for the tips that explain how to pass a failing check.',
		schema: optional
	},
	JEV_API_KEY: {
		description: 'API key for the JEV decisions API. Needed to score items.',
		schema: optional
	},
	JEV_BASE_URL: {
		description: 'Base URL of the JEV decisions API.',
		schema: withDefault('https://api.typesafe.ai/v1')
	},
	JEV_PATH: {
		description:
			'Path of the JEV endpoint under JEV_BASE_URL: /systemone for TypeSafe direct, /decisions for OpenRouter.',
		schema: withDefault('/systemone')
	},
	JEV_MODEL: {
		description: 'JEV release pinned by new rubric versions.',
		schema: withDefault('jev-1.14.0')
	}
});
