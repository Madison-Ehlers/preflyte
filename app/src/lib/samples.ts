// Two sample tickets: one agent-ready, one vague. Used by the home page and /demo.

export const SAMPLES = {
	strong: {
		kind: 'issue',
		title: 'Add an Export CSV button to the invoices table',
		body: `Finance reconciles invoices in a spreadsheet and today copies rows by hand from the invoices table (about 30 minutes a week). We want a one-click CSV export.

Acceptance criteria
- An "Export CSV" button appears above the invoices table for users with the "billing" role.
- Clicking it downloads invoices.csv containing every row that matches the current filters, not just the visible page.
- The columns are: invoice number, customer, issue date (ISO 8601), amount in cents, status.
- With zero matching rows the file contains only the header row.
- Exporting 10,000 rows completes in under 5 seconds.

Out of scope: PDF export, scheduled exports, changing the table's filters.

Verification: add an API test for the export endpoint (filters respected, empty result, 10,000-row fixture) and check in staging that the file opens in Excel.`
	},
	vague: {
		kind: 'issue',
		title: 'Improve exports',
		body: `Exporting is slow and annoying. We should make it better and maybe support more formats. Not sure which ones yet, TBD with finance. Would be nice if it was faster too.`
	}
} as const;
