// Checks for the home page: the user's own yes/no questions. Scoring happens on the server with JEV
// (POST /api/check); this module holds what the page and the server share.

export const PASS_SCORE = 70;

export type CheckDef = {
	id: string;
	label: string;
	question: string;
	weight: number;
	/** JEV's yes probability must reach this for the check to pass. */
	threshold: number;
	required: boolean;
};

export type Span = { start: number; end: number; tone: 'good' | 'bad' };

export const STARTER_CHECKS: CheckDef[] = [
	{
		id: 'done',
		label: 'Done',
		question:
			'Does the item give a clear definition of done: specific outcomes that someone could check off without asking a follow-up question?',
		weight: 1,
		threshold: 0.7,
		required: true
	},
	{
		id: 'bounded',
		label: 'Bounded',
		question:
			'Is the work bounded, with a clear end: one change whose edges are stated, rather than an open-ended theme?',
		weight: 1,
		threshold: 0.7,
		required: true
	},
	{
		id: 'verify',
		label: 'Verifiable',
		question:
			'Can the changes be verified: does it say how completion will be checked (tests, commands, or a manual check with its expected result)?',
		weight: 1,
		threshold: 0.7,
		required: true
	}
];

const STOP = new Set(
	'the a an is are was were be been there this that these those with what which when where does do did have has will would should could can for from into onto about your our their it its and or not any some each every work item request change changes clear give'.split(
		' '
	)
);

/** A short card label from a question: its first meaningful word, capitalized. */
export function labelFor(question: string) {
	const word = question
		.replace(/[^A-Za-z0-9' ]/g, ' ')
		.split(/\s+/)
		.find((w) => w.length > 3 && !STOP.has(w.toLowerCase()));
	return word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : 'Check';
}

/** Split text into runs for the highlight layer. Overlapping spans: the first one wins. */
export function segments(text: string, spans: Span[]) {
	const out: { text: string; tone: Span['tone'] | null }[] = [];
	let at = 0;
	for (const s of [...spans].sort((a, b) => a.start - b.start)) {
		if (s.end <= at || s.start >= text.length) continue;
		const start = Math.max(s.start, at);
		const end = Math.min(s.end, text.length);
		if (start > at) out.push({ text: text.slice(at, start), tone: null });
		out.push({ text: text.slice(start, end), tone: s.tone });
		at = end;
	}
	if (at < text.length) out.push({ text: text.slice(at), tone: null });
	return out;
}
