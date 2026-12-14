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
			'Static API keys, comma separated, each as name:key (e.g. madison:…,coworker:…). Required in production; every /api call and every page except the landing page needs one.',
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
