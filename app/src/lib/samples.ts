// Sample flight plans for the home page's "Try" chips: 20 agent-ready, 20 vague. Each click picks a different one.

export type Sample = { title: string; body: string };

export const READY: Sample[] = [
	{
		title: 'Add an Export CSV button to the invoices table',
		body: `Finance reconciles invoices in a spreadsheet and today copies rows by hand from the invoices table (about 30 minutes a week). We want a one-click CSV export.

Done when:
- An "Export CSV" button appears above the invoices table for users with the "billing" role.
- Clicking it downloads invoices.csv with every row that matches the current filters, not just the visible page.
- The columns are: invoice number, customer, issue date (ISO 8601), amount in cents, status.
- With zero matching rows the file contains only the header row.
- Exporting 10,000 rows completes in under 5 seconds.

Out of scope: PDF export, scheduled exports, changing the table's filters.

Verify: API test for the export endpoint (filters respected, empty result, 10,000-row fixture); check in staging that the file opens in Excel.`
	},
	{
		title: 'Show a "last synced" time on the dashboard header',
		body: `Support gets about 15 tickets a week from users who don't know their data is stale.

Done when:
- The dashboard header shows "Last synced 4 min ago", using the latest sync_runs.finished_at for the account.
- The text turns amber when the last sync is more than 60 minutes old.
- Hovering the text shows the exact timestamp in the user's time zone.
- With no completed sync it shows "Never synced".

Out of scope: triggering a sync from the header, changing the sync schedule.

Verify: component tests for 0 min, 59 min, 61 min and never; screenshot in staging.`
	},
	{
		title: 'Rate-limit the password reset endpoint',
		body: `POST /auth/reset can be called without limit, and we saw 40,000 requests from one IP last Tuesday.

Done when:
- More than 5 requests per email per hour return 429 with a Retry-After header.
- More than 20 requests per IP per hour return 429.
- Limited requests send no email.
- The limits live in config as RESET_LIMIT_EMAIL and RESET_LIMIT_IP.

Out of scope: CAPTCHA, limits on other auth endpoints.

Verify: integration test sends 6 requests for one email and asserts the 6th is 429 and only 5 emails were queued.`
	},
	{
		title: 'Let admins deactivate a user without deleting them',
		body: `Admins delete users to remove access, which also deletes their history. We need a reversible option.

Done when:
- User settings has a "Deactivate" button, visible to admins only.
- A deactivated user can't sign in; the sign-in page shows "Your account is deactivated."
- Their existing sessions end within 1 minute.
- Their past comments and tasks stay visible, with "(deactivated)" after their name.
- "Reactivate" restores sign-in.

Out of scope: bulk deactivation, SCIM.

Verify: end-to-end test: deactivate, sign-in fails, reactivate, sign-in succeeds.`
	},
	{
		title: 'Paginate GET /api/orders',
		body: `GET /api/orders returns every order, and accounts with 50k+ orders time out after 30 seconds.

Done when:
- The endpoint accepts limit (default 50, max 200) and cursor.
- The response includes next_cursor, or null on the last page.
- Orders are sorted by created_at descending, ties broken by id.
- Paging through returns every order exactly once.
- p95 latency for one page is under 300 ms on the 50k-order fixture.

Out of scope: filtering, changing the web UI.

Verify: API tests for default limit, max limit, last page, and a full walk of the 50k fixture.`
	},
	{
		title: 'Send a receipt email after a successful payment',
		body: `Customers ask support for receipts about 30 times a week.

Done when:
- Within 2 minutes of a payment reaching status "succeeded", the payer gets an email titled "Your receipt from Acme".
- It lists the amount, currency, date, last 4 card digits and the invoice number.
- A refunded payment sends no receipt.
- The send is idempotent: a retried webhook doesn't send a second email.

Out of scope: PDF attachments, receipts for past payments.

Verify: unit test on the template; integration test that replays the same webhook twice and asserts one email.`
	},
	{
		title: 'Add dark mode to the settings page',
		body: `The rest of the app already supports dark mode; settings still renders white.

Done when:
- Settings uses the existing theme tokens, with no hard-coded colors left in settings/*.svelte.
- With the OS in dark mode, every settings section renders on the dark background.
- Text contrast is at least 4.5:1 in both themes.

Out of scope: a manual theme toggle, other pages.

Verify: visual snapshot tests for light and dark; axe contrast check passes.`
	},
	{
		title: 'Retry failed webhook deliveries',
		body: `About 2% of outgoing webhooks fail on a transient 5xx and are never retried.

Done when:
- A delivery that gets a 5xx or a timeout is retried up to 5 times, after 1, 5, 15, 60 and 240 minutes.
- A 4xx response is not retried.
- Each attempt is recorded in webhook_attempts with its status code and duration.
- After the 5th failure the endpoint shows "Failing" in the webhooks UI.

Out of scope: manual redelivery, signing changes.

Verify: tests with a fake clock covering the schedule, the 4xx case and the final "Failing" state.`
	},
	{
		title: 'Add a search box to the docs sidebar',
		body: `Readers can't find pages; "where is X" is the top docs feedback item.

Done when:
- A search input sits at the top of the docs sidebar.
- Typing filters the sidebar to pages whose title or headings contain the query, case-insensitive.
- Matches are highlighted; no match shows "No pages found".
- Pressing "/" focuses the input.

Out of scope: full-text search of page bodies, search analytics.

Verify: component tests for match, no match and the "/" shortcut.`
	},
	{
		title: 'Make the signup form show field errors inline',
		body: `Today the signup form shows one red banner for any error, and 18% of signups abandon after an error.

Done when:
- Each invalid field shows its own message under it on blur and on submit.
- Messages: "Enter a valid email", "Use at least 12 characters", "That email is already registered".
- The first invalid field gets focus on submit.
- The banner is removed.

Out of scope: changing the validation rules, social sign-in.

Verify: end-to-end test for each message and the focus behavior; screen reader announces the error (aria-describedby).`
	},
	{
		title: 'Add an /api/health endpoint for the load balancer',
		body: `The load balancer checks "/" today, which renders a full page.

Done when:
- GET /api/health returns 200 with {"ok": true} when the database answers SELECT 1 within 500 ms.
- It returns 503 with {"ok": false} otherwise.
- It needs no authentication and does no other work.

Out of scope: detailed dependency checks, metrics.

Verify: API tests for healthy and database-down cases; point the staging load balancer at it and confirm targets stay healthy.`
	},
	{
		title: 'Cap uploaded avatars at 2 MB and resize to 256 px',
		body: `Some avatars are 15 MB photos and slow every page that lists users.

Done when:
- Uploads over 2 MB are rejected with "Images must be 2 MB or smaller".
- Accepted images are stored as 256×256 WebP, center-cropped.
- Existing avatars are untouched.

Out of scope: a crop UI, migrating old avatars.

Verify: tests with a 3 MB file (rejected), a 1 MB 4000×3000 JPEG (stored as 256×256 WebP) and a PNG with transparency.`
	},
	{
		title: 'Add keyboard shortcuts to approve and reject in the review queue',
		body: `Reviewers process about 400 items a day and mouse to each button.

Done when:
- "a" approves and "r" rejects the focused item, then focus moves to the next item.
- Shortcuts do nothing while typing in a text field.
- "?" opens a list of shortcuts.

Out of scope: customizable shortcuts.

Verify: end-to-end test approves 3 items with the keyboard and checks their statuses; test that typing "a" in the comment box does not approve.`
	},
	{
		title: 'Log slow database queries',
		body: `We can't see which queries cause the p99 spikes on /search.

Done when:
- Any query over 200 ms is logged at warn with its SQL (parameters redacted), duration and route.
- The threshold is config SLOW_QUERY_MS, default 200.
- Logging adds under 1 ms p95 overhead.

Out of scope: dashboards, alerting.

Verify: test runs pg_sleep(0.3) and asserts one warn line with redacted parameters; benchmark before/after.`
	},
	{
		title: 'Show order status on the order detail page',
		body: `Customers email support to ask where their order is (about 120 times a week).

Done when:
- The order page shows a status line: Placed, Packed, Shipped or Delivered, with the date of each step reached.
- Shipped orders show the carrier and a tracking link.
- Status updates within 1 minute of the warehouse event.

Out of scope: push notifications, editing orders.

Verify: component tests for each status; staging check with a real test shipment.`
	},
	{
		title: 'Remove the deprecated v1 /users endpoint',
		body: `v1 /users was deprecated in March; logs show zero calls in the last 60 days.

Done when:
- GET and POST /v1/users return 410 Gone with a link to the v2 docs.
- The v1 handler code and its tests are deleted.
- v2 endpoints are unchanged.

Out of scope: other v1 endpoints.

Verify: API test for the 410 responses; the existing v2 suite passes.`
	},
	{
		title: 'Add a "Copy link" button to each comment',
		body: `People screenshot comments to share them because there's no permalink.

Done when:
- Each comment has a "Copy link" action in its menu.
- It copies a URL like /tasks/123#comment-456 and shows "Link copied" for 2 seconds.
- Opening that URL scrolls to the comment and highlights it for 3 seconds.

Out of scope: share-to-Slack, public links.

Verify: end-to-end test copies a link, opens it, and asserts the comment is in view and highlighted.`
	},
	{
		title: 'Translate the checkout page into Spanish',
		body: `12% of visitors have Spanish as their browser language; checkout is English only.

Done when:
- With the browser language es-*, every string on /checkout is shown in Spanish from locales/es.json.
- Prices and dates use the es-ES formats.
- A missing key falls back to English and logs a warning.

Out of scope: other pages, a language picker.

Verify: test that no English string remains on /checkout in es; translations reviewed by the vendor.`
	},
	{
		title: 'Stop the nightly report job from running twice',
		body: `The nightly report sometimes runs on two instances and emails customers twice (6 times last month).

Done when:
- The job takes a Postgres advisory lock and exits if it can't get it.
- Only one report email per customer per night, even with 3 instances running.
- A skipped run logs "report already running".

Out of scope: moving the job to another scheduler.

Verify: test starts 3 workers at once and asserts one set of emails.`
	},
	{
		title: 'Add a character counter to the bio field',
		body: `Bios are cut off at 160 characters on save, and users don't know why.

Done when:
- Under the bio field a counter shows "42 / 160".
- It turns red past 160, and Save is disabled.
- Emoji count as one character.

Out of scope: changing the 160 limit.

Verify: component tests at 0, 160 and 161 characters and with emoji.`
	}
];

export const VAGUE: Sample[] = [
	{
		title: 'Improve exports',
		body: 'Exporting is slow and annoying. We should make it better and maybe support more formats. Not sure which ones yet, TBD with finance. Would be nice if it was faster too.'
	},
	{
		title: 'Fix the dashboard',
		body: 'The dashboard feels off. Some numbers look wrong? Can someone take a look and clean it up.'
	},
	{
		title: 'Make onboarding better',
		body: 'Users are confused when they sign up. Improve the flow.'
	},
	{
		title: 'Performance',
		body: 'Everything is kind of slow lately. Optimize where it makes sense.'
	},
	{
		title: 'Search is bad',
		body: "Search doesn't find stuff. Make it smarter, maybe use AI or something."
	},
	{
		title: 'Refactor the billing code',
		body: "It's a mess. Clean it up so it's easier to work with. Also fix any bugs you find along the way."
	},
	{ title: 'Mobile', body: 'Make the app work well on mobile.' },
	{
		title: 'Notifications',
		body: 'We need notifications. Email, push, maybe Slack. Figure out what makes sense.'
	},
	{
		title: 'Update the settings page',
		body: 'Settings needs a refresh. Modernize it and make it more intuitive.'
	},
	{
		title: 'Fix login issues',
		body: "Some people can't log in sometimes. Not sure why. Investigate and fix."
	},
	{
		title: 'Better error handling',
		body: 'Errors should be handled properly everywhere. Users should see nice messages.'
	},
	{
		title: 'Add analytics',
		body: 'We want to know how people use the product. Add tracking for the important stuff.'
	},
	{ title: 'Clean up the UI', body: 'The UI is inconsistent. Polish it so it looks good.' },
	{
		title: 'Improve the API',
		body: 'The API could be more robust. Add whatever endpoints customers need and document things.'
	},
	{ title: 'Accessibility', body: 'Make the site accessible.' },
	{
		title: 'Speed up the build',
		body: 'Builds take forever. Make them faster, maybe switch tools? TBD.'
	},
	{
		title: 'User permissions',
		body: 'We need better permissions. Admins, editors, viewers, maybe custom roles. Not sure yet.'
	},
	{
		title: 'Handle edge cases in checkout',
		body: 'There are some weird cases in checkout that break things. Handle them.'
	},
	{
		title: 'Make reports more useful',
		body: "Customers say reports aren't that useful. Add more charts and make them nicer?"
	},
	{
		title: 'Tech debt',
		body: 'Pay down tech debt in the backend. Upgrade dependencies, remove old code, etc.'
	}
];

/** A random sample from the pool that isn't the one currently shown (by title). */
export function pick(pool: Sample[], currentTitle?: string, random = Math.random): Sample {
	const options = pool.filter((s) => s.title !== currentTitle);
	return options[Math.floor(random() * options.length)] ?? pool[0];
}
