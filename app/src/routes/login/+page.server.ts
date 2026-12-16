import { fail, redirect } from '@sveltejs/kit';
import { auth, authConfigured, githubEnabled, passwordEnabled } from '$lib/server/auth';
import { authFail } from '$lib/server/auth/fail';
import { str } from '$lib/jev-types';
import type { Actions, PageServerLoad } from './$types';

/** Only same-site paths, so the sign-in page can't be used to bounce people to another site. */
function safeNext(raw: string | null) {
	return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\')
		? raw
		: '/rubrics';
}

export const load: PageServerLoad = ({ locals, url }) => {
	const next = safeNext(url.searchParams.get('next'));
	if (locals.user) redirect(303, next);
	return {
		next,
		configured: authConfigured && (githubEnabled || passwordEnabled),
		github: githubEnabled,
		password: passwordEnabled
	};
};

export const actions: Actions = {
	github: async ({ request }) => {
		const next = safeNext((await request.formData()).get('next') as string | null);
		if (!githubEnabled) return fail(503, { error: 'GitHub sign-in is not set up on this server.' });
		let url: string | undefined;
		try {
			const res = await auth.api.signInSocial({
				body: { provider: 'github', callbackURL: next, errorCallbackURL: '/login' },
				headers: request.headers
			});
			url = res.url;
		} catch (e) {
			return authFail(e);
		}
		if (!url) return fail(500, { error: 'GitHub didn’t give a sign-in address.' });
		redirect(303, url, { external: ['https://github.com'] });
	},
	/** Local development only: there is no GitHub app on localhost. */
	password: async ({ request }) => {
		if (!passwordEnabled) return fail(404, { error: 'Not available.' });
		const form = await request.formData();
		const email = str(form.get('email')).trim();
		const password = str(form.get('password'));
		const next = safeNext(form.get('next') as string | null);
		try {
			await auth.api
				.signInEmail({ body: { email, password }, headers: request.headers })
				.catch(async (e) => {
					// First time on this machine: make the account.
					const name = email.split('@')[0] || 'Dev';
					return auth.api
						.signUpEmail({ body: { email, password, name }, headers: request.headers })
						.catch(() => {
							throw e;
						});
				});
		} catch (e) {
			return authFail(e);
		}
		redirect(303, next);
	}
};
