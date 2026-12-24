# Is Preflyte worth it?

Report, 2026-12-23. The [first two rounds](11-check-experiment.md) only asked how good the build was. This one also
counts the person's effort, the cost of checking, and the cost of redoing a bad build.

## Findings

1. **The value comes from asking a person.** Rough requests were 27% right on the first build. An LLM rewrite that
   nobody checked was no better: 24%. With one short reply from a person, both approaches reached about 70%.
2. **Preflyte and "make this clearer" built equally well once a person replied** (70% and 71%). Preflyte's draft
   gave the person 30% less to read (496 words against 712) and used 6% fewer agent tokens in total.
3. **Checking first avoids needless rewrites.** Two requests were already fine. Rewriting them changed nothing in
   the result and used about two thirds more tokens.
4. **The checks interrupted people too often.** They stopped both fine requests. Across all 49 builds so far, they
   passed only 6 of the 25 plans that built well. [We have since changed them](#what-we-changed).
5. **The checks can't tell a guess from an answer.** All three unchecked LLM rewrites passed them, then built
   at 22 to 26%. So check what the person wrote, before an LLM rewrites it. A pass on a rewritten plan means little.

This is one build per version, on three rough requests and two fine ones. A program played the person.

## Why the earlier rounds misled us

They found that "make this clearer" did as well as Preflyte. But the agent doing the rewrite had the full spec, so
it was really a person who knew every answer. In real use an LLM does the rewrite, and it has to guess.

## How it was tested

- **Rough requests.** One or two sentences each: admin pages for a venue guide, aircraft maintenance tracking for a
  pilot logbook, and an analytics page for an energy inspection app.
- **Fine requests.** Two short, complete specs, used word for word: sorting tasks A to Z, and rescheduling a job.
- **Four versions of each rough request:**
  - built as written
  - rewritten by an LLM told to "make this clearer", with nobody checking
  - the same rewrite, plus one reply from the person
  - drafted by an LLM that ran Preflyte first and turned the gaps into at most 6 questions, plus one reply
- **The person** was an agent that knew the full spec. It could reply once, in at most 100 words.
- **Checks used:** Done, Rules and Walkthrough, the set suggested by the last round. The other checks were scored
  afterwards on the same plans.
- **Redo.** A build with a real failure went back once, with a list of what was wrong, and was graded again.
- **Blind.** Builders and graders didn't know which version they had. The rules were fixed before the first draft.
  Requests, apps and test scripts are from [ViBench 1.0](https://github.com/ViBench/vibench-public).

## Results

Averages for the three rough requests:

|                                  | As written | LLM rewrite, unchecked | LLM rewrite + person | Preflyte + person |
| -------------------------------- | ---------- | ---------------------- | -------------------- | ----------------- |
| Right on the first build         | 27%        | 24%                    | 71%                  | 70%               |
| Failed test steps to report      | 14         | 16                     | 5                    | 4                 |
| Words the person read before     | 0          | 0                      | 712                  | 496               |
| Words the person wrote before    | 0          | 0                      | 98                   | 99                |
| Right after one redo             | 77%        | 96%                    | 94%                  | 88%               |
| Right after one redo, major only | 88%        | 98%                    | 100%                 | 97%               |
| Agent tokens: plan               | 0          | 31k                    | 31k                  | 24k               |
| Agent tokens: first build        | 81k        | 81k                    | 101k                 | 87k               |
| Agent tokens: redo               | 93k        | 108k                   | 43k                  | 53k               |
| **Agent tokens: total**          | **175k**   | **220k**               | **175k**             | **164k**          |

First-build results for each request:

| Request     | As written | LLM rewrite, unchecked | LLM rewrite + person | Preflyte + person |
| ----------- | ---------- | ---------------------- | -------------------- | ----------------- |
| Venue admin | 30%        | 26%                    | 60%                  | 73%               |
| Maintenance | 26%        | 22%                    | 58%                  | 46%               |
| Analytics   | 24%        | 24%                    | 94%                  | 92%               |

- **Skipping the plan doesn't skip the person.** Without a reply up front, they had 14 to 16 failed steps to find
  and describe afterwards, against 4 or 5. The good results after a redo depend on that full, exact list.
- **The two fine requests** built at 100% either way. With a rewrite they took 41k and 93k tokens, instead of 21k
  and 60k.
- **Tokens** are how much each agent's conversation grew, not billed tokens. Grading and the stand-in person aren't
  counted.

### What the check costs

A check reads the plan once, with no LLM writing anything. Jev's
[listed price](https://vercel.com/ai-gateway/models/typesafe-ai/jev-1.14.0) is $0.04 per million input tokens, so a
check should cost well under a hundredth of a cent. A rewrite used about 31k tokens here. At
[Opus 5.6 prices](https://platform.claude.com/docs/en/about-claude/pricing) that is roughly 15 to 20 cents. Both
figures are estimates, not bills.

A plan that fails still needs an LLM and a person. The saving is on plans that pass, so it depends on the check
passing good plans.

### Does the check stop the right plans?

All 49 builds from the three rounds. "Good" means at least 90% right on the first build.

| Rule for passing                               | Good plans passed | Bad plans stopped |
| ---------------------------------------------- | ----------------- | ----------------- |
| Then: Done, Bounded and Verifiable, each 0.7   | 6 of 25           | 15 of 24          |
| Done, Rules and Walkthrough, each 0.7          | 0 of 25           | 24 of 24          |
| Average of Rules and Walkthrough at least 0.45 | 18 of 25          | 13 of 24          |

The third rule was chosen from the first 33 builds. On the 16 new ones it passed 4 of 6 good plans but stopped only
3 of 10 bad ones, because it also believes confident guesses. On the three rough requests, as the person wrote
them, every rule stopped all three.

### What we changed

Added later on 2026-12-23, with no new builds. We changed two of the starter checks:

- **Verifiable is now a tip.** It still shows, but it can't stop a plan, and it barely moves the score.
- **Done now accepts clear rules.** It asks: "Does the item state specific rules or outcomes the finished work must
  meet, so someone could tell done from not done?"

|                                  | Good plans stopped | Bad plans passed |
| -------------------------------- | ------------------ | ---------------- |
| Before                           | 19 of 25           | 9 of 24          |
| After                            | 1 of 25            | 13 of 24         |
| After, on the 21 plans held back | 1 of 10            | 6 of 11          |
| Before, on the same 21           | 8 of 10            | 5 of 11          |

- **How the wording was chosen.** We tried ten on 28 of the plans and picked one, then scored the other 21 with it
  once. We already knew how all 49 had built and scored under the old checks, so this isn't a fully fresh test.
- **All nine rough requests, as first written, are still stopped.** Two only just: they scored 0.63 and 0.66 on
  Done, where 0.7 passes.
- **All 13 bad plans that pass had already been rewritten or added to.** Six were filled in by an LLM or by our tips
  with nobody checking. Seven had a person's input but still left things out. The check sees whether a plan is
  specific, not whether it is right or complete.
- **Sanity check.** All 20 "ready" samples on the home page still pass, and all 20 "vague" ones are still stopped.
- **Existing workspaces keep the old wording.** Their starter check is their own saved copy.

## How to measure value from here

Count these for each plan, in tests and in real use:

1. **Right first time:** was the first build accepted without rework?
2. **Person's effort:** questions answered and words read before the build, plus problems reported after it.
3. **Total cost:** tokens for the plan, the build and any redo.
4. **Needless stops:** plans that failed the check, but the person changed nothing.
5. **Wrong passes:** plans that passed, but the build needed rework.

Preflyte is worth it when 1 goes up while 2 and 3 go down. Numbers 4 and 5 show whether the checks can be trusted.

## Suggested next steps

1. Run the check on the person's own words, before an LLM rewrites them.
2. If an LLM fills a gap, show the person the guess, even when the new plan passes.
3. Find a way to catch plans that are specific but wrong. [Needless stops are mostly fixed](#what-we-changed).
4. Try it with a real person on real Preflyte work, counting the five numbers above.

## Limits

- One build per version, so gaps under about 10 points could be chance. Preflyte won one request and lost another.
- The stand-in person knew every answer and read carefully. Real people know less, skim, and take breaks. This
  can't show how long sign-off takes or whether people would do it.
- We didn't test an LLM that asks questions without Preflyte here. We have since: see
  [the ask-first test](13-ask-first-test.md).
- Some grading calls could go either way. One more lenient call would lift Preflyte's result after a redo from 88%
  to 91%.
- We clarified three grading points after the first 5 of 16 grades. A machine restart and a usage limit interrupted
  the redo stage, and the two unfinished fixes were started again from scratch.
- The tests check details the person never mentioned, so 100% isn't a fair target for a 100-word reply.
