import { fail, redirect } from '@sveltejs/kit';
import { auth, authConfigured, googleEnabled, passwordEnabled } from '$lib/server/auth';
import { formAction } from '$lib/server/forms';
import { safeRedirectPath } from '$lib/server/http';
import { str } from '$lib/jev-types';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const next = safeRedirectPath(url.searchParams.get('next'));
	if (locals.user) redirect(303, next);
	return {
		next,
		configured: authConfigured && (googleEnabled || passwordEnabled),
		google: googleEnabled,
		password: passwordEnabled
	};
};

export const actions: Actions = {
	google: formAction(async ({ request }) => {
		const next = safeRedirectPath((await request.formData()).get('next'));
		if (!googleEnabled) return fail(503, { error: 'Google sign-in is not set up on this server.' });
		const { url } = await auth.api.signInSocial({
			body: { provider: 'google', callbackURL: next, errorCallbackURL: '/login' },
			headers: request.headers
		});
		if (!url) return fail(500, { error: 'Google didn’t give a sign-in address.' });
		redirect(303, url, { external: ['https://accounts.google.com'] });
	}),

	/** Local development only: there is no Google client on localhost. */
	password: formAction(async ({ request }) => {
		if (!passwordEnabled) return fail(404, { error: 'Not available.' });
		const form = await request.formData();
		const email = str(form.get('email')).trim();
		const password = str(form.get('password'));
		const signIn = () =>
			auth.api.signInEmail({ body: { email, password }, headers: request.headers });
		// First time on this machine: make the account.
		const signUp = () =>
			auth.api.signUpEmail({
				body: { email, password, name: email.split('@')[0] || 'Dev' },
				headers: request.headers
			});
		await signIn().catch((e: unknown) =>
			signUp().catch(() => {
				throw e;
			})
		);
		redirect(303, safeRedirectPath(form.get('next')));
	})
};
