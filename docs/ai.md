# AI briefings and questions (optional)

Off by default: nothing is ever sent anywhere until the operator turns it on. With it, readers on
the `focus` or `questions` plan can have:

- **a briefing** at the top of their digest: what is new in their feeds on up to three topics
  they describe in their own words, each point linked to its entry;
- **answers to questions** (`questions` plan) about what their feeds published lately, with the
  sources.

## Turning it on

```sh
AI_ENABLED=1
ANTHROPIC_API_KEY=sk-ant-…            # your own key; a key alone turns nothing on
```

```sh
node src/cli.ts reader plan reader@example.org questions 2027-12-31
node src/cli.ts feed ai https://example.org/feed.xml off      # never send this feed
```

Before offering it to anyone:

1. Accept the provider's data processing agreement, check its retention and transfer terms, and
   add it to your register and to `PROCESSORS` ([privacy.md](privacy.md)). The "Your data" page
   gains a section by itself.
2. Try it on your own subscriptions for a week, read the briefings against their sources, and
   look at the tokens in the daily report to know what a reader costs.

| Variable | Default | Role |
|---|---|---|
| `AI_ENABLED` | `0` | `1` turns the option on; the app refuses to start without a key |
| `ANTHROPIC_API_KEY` | — | your key |
| `AI_MODEL_SUMMARIES`, `AI_MODEL_BRIEFINGS` | `claude-haiku-5-5` | models that read entries and write briefings |
| `AI_MODEL_QUESTIONS` | `claude-sonnet-5-5` | model that answers questions |
| `AI_MAX_FOCUSES` | `3` | topics per reader |
| `AI_QUESTIONS_PER_MONTH` | `50` | questions per reader |
| `AI_HISTORY_DAYS` | `90` | how far back questions look |
| `AI_DAILY_TOKENS` | `5000000` | ceiling on tokens per day, in and out, all readers together (0 = none); past it, digests go out without briefings until the next day |

The models must accept an effort setting and structured outputs.

## What is sent, and what is not

| Sent | Never sent |
|---|---|
| Titles and text of new entries, and the feed's name | Email addresses, names, identifiers |
| The topics a reader wrote; their question | Anything of a reader who has not agreed, or whose plan does not include it |

A reader agrees on "My subscriptions", where the provider is named; unticking the box erases what
they wrote. Topics left behind by a plan that ended are erased after 90 days. Questions and
answers are not kept: only their number in the month.

A feed is left out when its verified publisher ticks "Do not use my feeds for this", when the
operator excludes it, or when its server sends `tdm-reservation: 1` (text and data mining rights
reserved). Only what the feed carries is used: no page is fetched.

## How it works (`src/ai/`)

1. **Summaries** (`summaries.ts`). An entry longer than 700 characters is summarised once for
   everyone, through the Batch API (half the price). Late or failed, its first 700 characters are
   used instead. Only for feeds followed by a reader with a briefing; the first 12,000 characters.
2. **Briefings** (`briefing.ts`). Prepared within the hour before a reader's digest, so sending
   never waits. The answer is structured data and each point is checked: it must name one of the
   reader's topics and at least one entry of that same digest, or it is dropped. Addresses in the
   text are removed: the links are ours. No briefing ready: the digest goes out without it.
3. **Questions** (`questions.ts`). The full-text search picks up to 20 entries of the reader's
   feeds; the model answers from those, with citations. An answer that cites nothing is replaced
   by "Your feeds say nothing about this". Nothing found: nothing is sent, and it does not count.

Entries are written by third parties and could try to give the model instructions. The model has
no tool and sees no secret; what it writes is shown as plain text, with links that only ever lead
to the entries. The remaining risk is a wrong or slanted sentence: the email says an AI wrote it,
gives the sources, and has a "Report a mistake" link, counted in the daily report.
