# Does Preflyte beat "ask me what's unclear"?

Report, 2026-12-24. The [value test](12-value-test.md) found that the value comes from asking a person before the
build. But anyone can tell a coding agent "ask me what's unclear before you build" for free. This compares the two.

## Findings

1. **Preflyte did a little better on two rough requests and tied on the third.** That is encouraging, but it is one
   build per version.
2. **One question made the difference.** Preflyte's Bounded check made the agent ask what was in and out of the first
   version. The person then named features the agent would have missed. That was worth more points than the whole gap.
3. **On the request that was already complete, Preflyte asked nothing.** The free version asked two questions, and
   neither changed the result.
4. **Preflyte didn't save effort or tokens on rough requests.** Both versions cost about the same.
5. **The free version might catch up with one more line,** such as "and check what's in and out of scope". We haven't
   tested that, and it decides how much Preflyte adds.

## Results

Share of test points on the first build:

| Request                      | As written | "Ask me what's unclear" | Preflyte |
| ---------------------------- | ---------- | ----------------------- | -------- |
| Venue admin (rough)          | 30%        | 34%                     | 44%      |
| Aircraft maintenance (rough) | 26%        | 39%                     | 52%      |
| Invites and channels (rough) | 64%        | 96%                     | 96%      |
| Job rescheduling (complete)  | 100%       | 100%                    | 100%     |

Effort and cost:

|                                       | "Ask me what's unclear" | Preflyte |
| ------------------------------------- | ----------------------- | -------- |
| Rough: words the person read          | 189                     | 211      |
| Rough: words the person wrote         | 102                     | 116      |
| Rough: agent tokens, asking and build | 113k                    | 112k     |
| Rough: failed test steps              | 10                      | 9        |
| Complete: questions                   | 2                       | 0        |
| Complete: words read and written      | 122                     | 0        |

Rough figures are averages over the three requests. On the complete request, asking first also used 29k more tokens.
Most of that is our setup: one agent read the code to ask and another read it again to build.

### Where the gap came from

- **Venue admin.** Asked what to add or drop, the person named search, a category filter, and hashtags that become
  keywords. Those were worth 26 of 194 points. The free version never asked, so it built none of them.
- **Aircraft maintenance.** Asked where this version stops, the person named an extra time field on flights and in the
  export. That was worth 23 of 125 points.
- **Other differences went against Preflyte:** 6 and 7 points, on details neither version asked about.

## How it was tested

- **Requests** came from the earlier rounds, and none were used to choose the current wording of the checks.
- **Free version.** An agent read the request and the app, and was told: "Ask me what's unclear before you build."
- **Preflyte version.** The live check on dev ran first. If the plan passed, the agent carried on. If not, it asked only
  about the failing checks, the behavior proposed in PR 43.
- **The person** was an agent with the full spec. It answered only what was asked, in at most 150 words, and didn't know
  which version it was answering.
- **Blind.** Builders and graders weren't told the version. The rules were fixed before the first question.
- **Reused.** Preflyte asked nothing on the complete request, so its build is the "as written" one from last round.

## Limits

- Four requests, one build each. Gaps of 10 and 13 points could partly be chance.
- The person was an agent. It always had an answer ready when asked what else belonged in the version. A real person
  may not.
- Each version got one round of questions, and no build was sent back.
- The scope question works because these requests left out whole features. Requests that don't may gain nothing.
