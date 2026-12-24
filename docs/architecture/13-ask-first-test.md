# Does Preflyte beat "ask me what's unclear"?

Report, 2026-12-24. The [value test](12-value-test.md) found that the value comes from asking a person before the
build. But anyone can tell a coding agent to ask first, for free. This compares Preflyte with two free prompts:

- **Ask:** "Ask me what's unclear before you build."
- **Ask with scope:** "Ask me what's unclear before you build, including what's in and out of this version."

## Findings

1. **Preflyte's builds were no better than the free prompt with scope:** 64% and 66% right on average, over three
   rough requests. Each won one and they tied on the third.
2. **The scope question matters.** The plain free prompt averaged 56%. Asking what's in and out brought up features
   that the person hadn't mentioned.
3. **Preflyte asked for less of the person's time.** On rough requests they read 211 words, against 322 with the
   scope prompt.
4. **Preflyte knew when not to ask.** On the request that was already complete, it asked nothing. The free prompts
   asked two and three questions.
5. **Single builds are too noisy to separate these.** One detail nobody asked about moved a result by 10 percentage
   points.

So Preflyte's likely value is deciding when to ask and keeping it short, not better builds. The evidence for "when not
to ask" is one request here, plus the 24 of 25 good plans that the new checks pass.

## Results

Share of test points on the first build:

| Request                      | As written | Ask  | Ask with scope | Preflyte |
| ---------------------------- | ---------- | ---- | -------------- | -------- |
| Venue admin (rough)          | 30%        | 34%  | 66%            | 44%      |
| Aircraft maintenance (rough) | 26%        | 39%  | 34%            | 52%      |
| Invites and channels (rough) | 64%        | 96%  | 96%            | 96%      |
| **Average, rough**           | **40%**    | 56%  | 66%            | 64%      |
| Job rescheduling (complete)  | 100%       | 100% | not built      | 100%     |

Effort and cost:

|                                       | Ask  | Ask with scope | Preflyte |
| ------------------------------------- | ---- | -------------- | -------- |
| Rough: words the person read          | 189  | 322            | 211      |
| Rough: words the person wrote         | 102  | 144            | 116      |
| Rough: agent tokens, asking and build | 113k | 111k           | 112k     |
| Rough: failed test steps              | 10   | 7              | 9        |
| Complete: questions                   | 2    | 3              | 0        |
| Complete: words read and written      | 122  | 217            | 0        |

Rough figures are averages over the three requests.

### Why the results swing

- **Venue admin.** The scope prompt and Preflyte both led the person to mention hashtags in reviews. The scope prompt
  also drew out how photos and empty ratings should work. And its build happened to open the edit page after adding a
  place, which nobody had asked about: that alone was worth 20 of 194 test points.
- **Aircraft maintenance.** With Preflyte, "Where does this version stop?" made the person mention an extra time field on
  flights, worth 23 of 125 test points. With the scope prompt, the person got nine questions, used up their word limit and never
  mentioned it.

## How it was tested

- **Requests** came from the earlier rounds, and none were used to choose the current wording of the checks.
- **Free prompts.** An agent read the request and the app, and was given the prompt above.
- **Preflyte.** The live check on dev ran first. If the plan passed, the agent carried on. If not, it asked only about the
  failing checks, the behavior proposed in PR 43.
- **The person** was an agent with the full spec. It answered only what was asked, in at most 150 words, and wasn't told
  which version it was answering.
- **Blind.** Builders and graders weren't told the version. The rules for each part were fixed before its first question.
- **Order.** The scope prompt was added after we had seen the other results, because the scope question looked like the
  cause of Preflyte's lead over the plain prompt.
- **Reused.** Preflyte asked nothing on the complete request, so its build is the "as written" one from last round.

## Limits

- Four requests, one build each.
- The person was an agent with every answer ready. A real person may not think of a missing feature when asked.
- Each version got one round of questions, and no build was sent back.
