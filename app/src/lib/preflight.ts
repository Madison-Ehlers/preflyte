// Instant, in-browser preview of a Preflyte check.
//
// It asks the same six library questions as the demo definition of done, answers each one with simple text
// rules instead of the scoring model, and scores the answers exactly like the server does (weights,
// per-question thresholds, required questions, pass score). Full scoring goes through /api/score.

import { LIBRARY, type LibraryQuestion } from './library';
import type { ScoreCriteria } from './jev-types';

export const PASS_SCORE = 70;

export const QUESTION_IDS = [
	'context.problem',
	'scope.single_unit',
	'ac.present',
	'ac.testable',
	'verify.how',
	'verify.no_open_questions'
] as const;

export type Span = { start: number; end: number; tone: 'good' | 'bad' };

export type Check = {
	question: LibraryQuestion;
	/** Short label for the card. */
	label: string;
	/** 0..1, the same scale the server normalizes model answers to. */
	value: number;
	/** For score questions: the level picked (0-based). */
	level: number | null;
	passed: boolean;
	/** What kind of answer this is, e.g. "Yes · 0.92" or "Level 3 of 4". */
	answer: string;
	/** One short line on what to add, shown when the check fails. */
	hint: string;
	/** Text to append when the user clicks to fix it; null means "select the problem" instead. */
	scaffold: string | null;
	/** Where in the text this answer came from. */
	spans: Span[];
};

export type State = 'empty' | 'draft' | 'close' | 'done';

export type Preflight = {
	checks: Check[];
	score: number;
	passed: boolean;
	state: State;
	/** Weighted sum behind the score, for the hover breakdown. */
	earned: number;
	possible: number;
};

const LABELS: Record<(typeof QUESTION_IDS)[number], string> = {
	'context.problem': 'Why',
	'scope.single_unit': 'Scope',
	'ac.present': 'Done when',
	'ac.testable': 'Testable',
	'verify.how': 'Verify',
	'verify.no_open_questions': 'Decided'
};

const HINTS: Record<(typeof QUESTION_IDS)[number], [string, string | null]> = {
	'context.problem': ['Say who it is for and why it matters.', '\n\nWhy: '],
	'scope.single_unit': ['Keep it to one change. Say what is out.', '\n\nOut of scope:\n- '],
	'ac.present': ['List what must be true when it is done.', '\n\nDone when:\n- \n- '],
	'ac.testable': ['Swap vague words for numbers or exact behavior.', null],
	'verify.how': ['Say how you will check it.', '\n\nVerify:\n- '],
	'verify.no_open_questions': ['Decide the open questions first.', null]
};

const LIST_ITEM = /^[ \t]*(?:[-*+•]|\d+[.)]|\[[ xX]\])[ \t]+(\S.*)$/gm;
const HEADER = /^[ \t]*#{0,6}[ \t]*([A-Za-z][A-Za-z '/-]{1,40}):?[ \t]*$/;

const CONCRETE =
	/\d|`[^`]+`|"[^"]+"|“[^”]+”|\b(returns?|shows?|displays?|downloads?|contains?|equals?|responds?|redirects?|appears?|creates?|saves?|sends?|rejects?|fails?|errors?|status|headers?|buttons?|fields?|columns?|rows?|files?|endpoints?|pages?|exactly|only|every|no longer|at most|at least|under|within|before|after)\b/i;
const VAGUE =
	/\b(better|faster|nicer?|improved?|improve|cleaner|clean up|robust|intuitive|user[- ]friendly|seamless(?:ly)?|works? well|properly|as needed|etc\.?|optimi[sz]e|modern|good|great|easy|simple|polish(?:ed)?|sleek|annoying|slow|stuff|things)\b/gi;
const OPEN =
	/\b(?:TBD|TBC|TODO|not sure|maybe|unclear|undecided|to be decided|figure out|somehow|or something)\b|\?\?+|\?(?=\s|$)/gim;
const WHY =
	/\b(because|so that|so we|in order to|today|currently|right now|users?|customers?|finance|support|team|admins?|minutes?|hours?|days?|weekly|every week|by hand|manually|why)\b/gi;
const VERIFY =
	/\b(tests?|tested|testing|verify|verified|verification|check (?:that|in|on)|run `?[\w-]+|staging|e2e|end[- ]to[- ]end|manual(?:ly)? check|screenshot|expect(?:ed)?|assert|CI)\b/gi;
const OUT_OF_SCOPE =
	/\b(out of scope|not in scope|non-goals?|won't|will not|do not change|don't change|excluded?|not part of this)\b/gi;
const BUNDLED = /\b(also|as well as|and maybe|while we'?re at it|plus|etc\.?|and more)\b/gi;
const THEME_WORDS =
	/\b(improve|revamp|overhaul|rework|refactor everything|all the|everything|better)\b/i;

function matches(text: string, re: RegExp, tone: Span['tone']): Span[] {
	const out: Span[] = [];
	for (const m of text.matchAll(
		new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
	)) {
		if (m[0].length) out.push({ start: m.index, end: m.index + m[0].length, tone });
	}
	return out;
}

type Item = { text: string; start: number; end: number; section: 'criteria' | 'out' | 'verify' };

/** List items, tagged by the section header above them. */
export function listItems(text: string): Item[] {
	const lines = text.split('\n');
	const headerAt = new Map<number, Item['section']>();
	let offset = 0;
	let section: Item['section'] = 'criteria';
	for (const line of lines) {
		const h = line.match(HEADER);
		if (h) {
			const name = h[1].toLowerCase();
			section = /out of scope|not doing|non-goal|exclud/.test(name)
				? 'out'
				: /verif|test|how to check|qa/.test(name)
					? 'verify'
					: 'criteria';
		}
		headerAt.set(offset, section);
		offset += line.length + 1;
	}
	const items: Item[] = [];
	for (const m of text.matchAll(LIST_ITEM)) {
		let sec: Item['section'] = 'criteria';
		for (const [at, s] of headerAt) if (at <= m.index) sec = s;
		items.push({ text: m[1], start: m.index, end: m.index + m[0].length, section: sec });
	}
	return items;
}

const words = (s: string) => s.match(/[A-Za-z0-9']+/g)?.length ?? 0;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

function answer(q: LibraryQuestion, value: number, level: number | null) {
	if (q.type === 'score') {
		const levels = (q.criteria as ScoreCriteria).levels;
		return `Level ${level! + 1} of ${levels.length}`;
	}
	return `${value >= 0.5 ? 'Yes' : 'No'} · ${value.toFixed(2)}`;
}

/** Answer one question about the text. Returns a 0..1 value (or a level) and the spans it used. */
function judge(id: (typeof QUESTION_IDS)[number], text: string, items: Item[]) {
	const criteria = items.filter((i) => i.section === 'criteria' && words(i.text) > 0);
	switch (id) {
		case 'context.problem': {
			const hits = matches(text, WHY, 'good');
			const distinct = new Set(hits.map((h) => text.slice(h.start, h.end).toLowerCase())).size;
			const value = words(text) < 12 ? Math.min(0.3, 0.1 * distinct) : 0.15 + 0.22 * distinct;
			return { value: clamp(value), level: null, spans: hits };
		}
		case 'scope.single_unit': {
			const firstLine = text.trim().split('\n')[0] ?? '';
			const out = matches(text, OUT_OF_SCOPE, 'good');
			const bundled = matches(text, BUNDLED, 'bad');
			let level = 2;
			if (out.length || items.some((i) => i.section === 'out')) level += 1;
			level -= Math.min(2, bundled.length);
			if (THEME_WORDS.test(firstLine)) level -= 2;
			if (words(text) < 6) level = 0;
			if (criteria.length > 10) level = Math.min(level, 1);
			level = Math.max(0, Math.min(3, level));
			const spans = [...out, ...bundled];
			const t = THEME_WORDS.exec(firstLine);
			if (t) {
				const at = text.indexOf(firstLine) + t.index;
				spans.push({ start: at, end: at + t[0].length, tone: 'bad' });
			}
			return { value: level / 3, level, spans };
		}
		case 'ac.present': {
			const n = criteria.length;
			const value = n >= 3 ? 0.95 : n === 2 ? 0.85 : n === 1 ? 0.45 : 0.08;
			return {
				value,
				level: null,
				spans: criteria.map((i) => ({ start: i.start, end: i.end, tone: 'good' as const }))
			};
		}
		case 'ac.testable': {
			const vague = matches(text, VAGUE, 'bad');
			if (!criteria.length) return { value: vague.length ? 0.02 : 0.05, level: null, spans: vague };
			const spans: Span[] = [...vague];
			let sum = 0;
			for (const i of criteria) {
				const concrete = CONCRETE.test(i.text);
				const isVague = new RegExp(VAGUE.source, 'i').test(i.text);
				sum += concrete && !isVague ? 1 : concrete ? 0.4 : isVague ? 0 : 0.35;
				if (concrete && !isVague) spans.push({ start: i.start, end: i.end, tone: 'good' });
			}
			return { value: sum / criteria.length, level: null, spans };
		}
		case 'verify.how': {
			const hits = matches(text, VERIFY, 'good');
			const listed = items.some((i) => i.section === 'verify');
			const value = listed || hits.length >= 2 ? 0.9 : hits.length ? 0.7 : 0.12;
			return { value, level: null, spans: hits };
		}
		case 'verify.no_open_questions': {
			const hits = matches(text, OPEN, 'bad');
			return { value: clamp(0.95 - 0.35 * hits.length), level: null, spans: hits };
		}
	}
}

/** Run the six questions over a ticket or prompt and score it like the server does. */
export function preflight(text: string): Preflight {
	const items = listItems(text);
	const empty = words(text) < 3;
	let earned = 0;
	let possible = 0;
	const checks: Check[] = QUESTION_IDS.map((id) => {
		const question = LIBRARY.find((q) => q.id === id)!;
		const raw = empty
			? { value: 0, level: question.type === 'score' ? 0 : null, spans: [] }
			: judge(id, text, items);
		const value = round2(raw.value);
		const passed = !empty && value >= question.threshold;
		earned += question.weight * value;
		possible += question.weight;
		const [hint, scaffold] = HINTS[id];
		return {
			question,
			label: LABELS[id],
			value,
			level: raw.level,
			passed,
			answer: answer(question, value, raw.level),
			hint,
			scaffold,
			spans: raw.spans.sort((a, b) => a.start - b.start)
		};
	});
	const score = empty ? 0 : Math.round((100 * earned) / possible);
	const passed =
		!empty && checks.every((c) => c.passed || !c.question.required) && score >= PASS_SCORE;
	const state: State = empty ? 'empty' : passed ? 'done' : score >= 50 ? 'close' : 'draft';
	return { checks, score, passed, state, earned: round2(earned), possible };
}

/** Split text into runs for the highlight layer. Overlapping spans: the first one wins. */
export function segments(text: string, spans: Span[]) {
	const out: { text: string; tone: Span['tone'] | null }[] = [];
	let at = 0;
	for (const s of [...spans].sort((a, b) => a.start - b.start)) {
		if (s.end <= at) continue;
		const start = Math.max(s.start, at);
		if (start > at) out.push({ text: text.slice(at, start), tone: null });
		out.push({ text: text.slice(start, s.end), tone: s.tone });
		at = s.end;
	}
	if (at < text.length) out.push({ text: text.slice(at), tone: null });
	return out;
}
