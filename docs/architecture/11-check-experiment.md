# Which checks lead to better builds?

Report, 2026-12-22. Nothing in the app changed. We tried three checks that ask different questions from the
starter ones, and measured what coding agents built from the flyte plans each check produced.

## Findings

1. **Improving a rough flyte plan helped a lot. Which question prompted it mattered much less.** Rough plans
   passed 48% of test points. Every improved version passed 80 to 89%.
2. **No check clearly beat a teammate saying "make this clearer"** (85%). Walkthrough was highest at 89% and
   today's starter checks lowest at 80%, but nearly all of that gap comes from one of the three plans.
3. **Rules and Walkthrough fixed different mistakes.** Rules got error handling and limits built. Walkthrough got
   the right screens and messages built. Each missed what the other caught.
4. **Verifiable looks like the wrong question.** It scored 0.04 to 0.08 out of 1 on the benchmark's own detailed
   specs, the same as on the rough plans. Plans written to pass it spent words on checking steps, not behavior.
5. **Decided isn't useful as worded.** None of the new plans passed it, and its score didn't track build quality.

This is one build per version on three plans. Treat it as a direction, not proof.

> **Correction, 2026-12-23:** "make this clearer" did well here because the agent rewriting the plan knew the full
> spec. When an LLM has to guess, the rewrite doesn't help. See [the value test](12-value-test.md).

## What was checked

Each set was sent word for word to `POST /api/check` on dev, with the default threshold (0.7).

| Set             | Check       | Question                                                                                                                                     |
| --------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Starter (today) | Done        | Does the item give a clear definition of done: specific outcomes that someone could check off without asking a follow-up question?           |
|                 | Bounded     | Is the work bounded, with a clear end: one change whose edges are stated, rather than an open-ended theme?                                   |
|                 | Verifiable  | Can the changes be verified: does it say how completion will be checked (tests, commands, or a manual check with its expected result)?       |
| New 1           | Decided     | If two developers built this separately without talking, would users see the same behavior: are the choices users would notice already made? |
| New 2           | Rules       | Does it state the rules: who may do what, exact limits or values, and what happens when something is empty, wrong or not allowed?            |
| New 3           | Walkthrough | Could you walk through it as a user: where each step starts, what the screen shows, where you end up, and how today's screens change?        |

The new questions come from what went wrong in the
[pilot](https://github.com/Madison-Ehlers/preflyte/pull/40#issuecomment-7964853052): agents guessed at choices,
skipped limits and error cases, and put things on the wrong screen.

## How it was tested

- **Plans.** Three features from [ViBench 1.0](https://github.com/ViBench/vibench-public), each added to a small
  working app: invites and channels in a team chat, search and blog admin on a company website, and spectator mode
  in a party game. We picked the longest specs that needed no test data, before scoring anything.
- **Versions.** Each plan started as a one-sentence rough request. An agent playing the product owner, who knew the
  full spec, improved it five ways: with each of the four sets (up to 4 runs, stopping at a pass), and with only
  "make this clearer". With the rough version, that is 6 versions and 18 builds.
- **80-word limit.** In the pilot, improved plans reached 98% and couldn't be told apart. The limit made the owner
  choose what to say, so the question had to guide the choice.
- **Builds.** Same agent, prompt and starting app. Only the plan differed, and builders couldn't ask questions.
- **Grading.** Separate agents ran ViBench's browser test scripts without seeing the plan or which version it was.
  A test step scores only if everything in it holds. The rules were written down before the first build.

## Results

Share of test points passed:

| Version             | Chat | Website | Game | Average | Average, major failures only | Build tokens | Plan tokens |
| ------------------- | ---- | ------- | ---- | ------- | ---------------------------- | ------------ | ----------- |
| Rough               | 64%  | 27%     | 53%  | 48%     | 64%                          | 58k          | 0           |
| Starter (today)     | 96%  | 44%     | 100% | 80%     | 87%                          | 62k          | 10k         |
| Rules               | 100% | 58%     | 91%  | 83%     | 91%                          | 61k          | 11k         |
| "Make this clearer" | 100% | 55%     | 100% | 85%     | 91%                          | 64k          | 9k          |
| Decided             | 100% | 56%     | 100% | 85%     | 93%                          | 62k          | 11k         |
| Walkthrough         | 96%  | 71%     | 100% | 89%     | 92%                          | 62k          | 11k         |

"Major failures only" ignores checks the test scripts mark as non-fatal, such as the exact wording of a message.
Tokens are how much each agent's conversation grew, not billed tokens.

What made the difference:

- **Walkthrough's lead is mostly on-screen messages.** Its website plan quoted the success and delete messages.
  Without minor checks, its lead on that plan shrinks from 13 points to 3.
- **Walkthrough left out a rule.** Its chat plan never said which characters a channel name may use, so the build
  accepted spaces and symbols. The starter plan had the same gap.
- **Rules caught what the others missed.** On the website, only the Rules build passed the test for form errors.
  The Rules and Decided plans were the only ones whose builds rejected duplicate posts.
- **Every short website plan missed details,** such as which keywords find which page. No question makes up for
  leaving that out.

### Does a check's score predict the build?

We compared pairs of versions of the same plan whose builds differed by more than 2 points. A useful check gives the better build's plan the higher score.
50% is a coin flip.

| Set             | Pilot plans (15) | New plans (18)   | New plans, rough ones left out |
| --------------- | ---------------- | ---------------- | ------------------------------ |
| Starter (today) | 50%              | 65% (22 of 34)   | 3 of 11                        |
| Decided         | 56%              | 47% (16 of 34)   | 4 of 11                        |
| Rules           | 89%              | 76% (26 of 34)   | 7 of 11                        |
| Walkthrough     | 96%              | 66% (22.5 of 34) | 4 of 11                        |

The pilot column compares good builds (over 90%) with the rest, across all three pilot features, and the questions
were written after seeing the pilot. The new plans are the fairer test. There, Rules held up best and Walkthrough's
early lead mostly disappeared. Neither can yet rank plans that are already decent.

The 70 pass mark doesn't fit the new questions either. The full specs scored 51, 86 and 34 on Rules, and 53, 58 and
57 on Walkthrough, so most of them would fail.

## Suggested next step

Try a starter set of **Done, Rules and Walkthrough**, without Verifiable, and choose pass marks from plans known to
be good. We haven't tested that combination. Test it against "make this clearer" on more plans, with several builds
each, before changing what people see.

## Limits

- Three plans and one build each. Two of the three plans were close to the ceiling, so the website plan decides most
  of the ranking. Differences under about 10 points could be chance.
- The product owner was an agent with the full answer in hand and an 80-word limit. Real owners know less and can
  write more.
- Graders are agents too. They disagreed on one game step, where a night ends too fast for a vote to be seen. We
  accepted it in every build that had the feature, before learning which version was which. Without that ruling,
  Walkthrough and Decided tie at 85%, and "make this clearer" drops to 81%.
- We didn't build from the full specs this time, so the best possible score isn't known.
- Four plans were trimmed by a word or two after their last check. The scores used in this report are from the final
  text.
