import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { DATABASE_URL } from '$app/env/private';

type Db = ReturnType<typeof create>;

function create() {
	if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
	return drizzle(postgres(DATABASE_URL), { schema });
}

let instance: Db | undefined;

/**
 * Connects on first use, not at import, so the app can be built (and its open routes served) before the
 * database is configured.
 */
export const db = new Proxy({} as Db, {
	get(_, prop) {
		instance ??= create();
		const value: unknown = Reflect.get(instance, prop, instance);
		return typeof value === 'function'
			? (value as (...a: unknown[]) => unknown).bind(instance)
			: value;
	}
});
