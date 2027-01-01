# reconwright

[![checks](https://github.com/ajsonamzi/reconwright/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/ajsonamzi/reconwright/actions/workflows/checks.yml?query=branch%3Amain)

AI-assisted payment reconciliation on synthetic data, with checks at every layer.

> [!NOTE]
> **Phase 1, in progress.** The pipeline, the gates and the sabotage suite exist. The reconciliation engine is being built now. No numbers are claimed until the repo's own benchmark measures them.

| To see | Look at |
| --- | --- |
| Every check, the deliberate breaks that prove it, and what is still a stub | [docs/GATES.md](docs/GATES.md) |
| The sabotage suite's results, case by case | the summary that it writes at its end, in each [run on main](https://github.com/ajsonamzi/reconwright/actions/workflows/checks.yml?query=branch%3Amain). GitHub shows it after signing in |
| How a change is reviewed | the review record on every [merged pull request](https://github.com/ajsonamzi/reconwright/pulls?q=is%3Apr+is%3Amerged) from [#5](https://github.com/ajsonamzi/reconwright/pull/5) on |
| Why it is built this way | the decisions in [docs/adr](docs/adr) and the rules in [docs/specs](docs/specs) |
| What it costs | R0, on the free plans that [docs/FREE-TIER.md](docs/FREE-TIER.md) looks at |

## What it will do

reconwright matches bank statement lines to what is owed (synthetic customer invoices and insurance premiums). Rules settle what they can. A language model is asked only about what the rules can't settle, and it can suggest but never decide: a match is posted automatically only when every guard passes, and everything else goes to a person. Every run is idempotent, and the audit trail is a tamper-evident hash chain.

```mermaid
flowchart LR
    lines[Bank statement lines] --> rules[Rules]
    owed[Invoices and premiums] --> rules
    rules -- settled --> guards{Does every guard pass?}
    rules -- not settled --> model[Language model suggests a match]
    model --> guards
    model -- no answer --> person[A person decides]
    guards -- yes --> posted[Posted automatically]
    guards -- no --> person
    posted --> trail[(Audit trail)]
    person --> trail
```

## How it is checked

Every pull request runs eleven layers of checks, from pipeline policy (L0) to resilience (L10), listed in [docs/GATES.md](docs/GATES.md). A check counts only once it has been seen to fail: the sabotage suite breaks the repo on purpose, one case at a time, and each case must be caught by the check it names.

## How it stays free

It runs at R0: tests and benchmarks on GitHub Actions, a demo on Cloudflare's free plan with no payment method on file, and nothing paid without an approved cost record. The free-tier facts it relies on, with sources and the date checked, are in [docs/FREE-TIER.md](docs/FREE-TIER.md).

## How it is built

Built with Claude Code, on my personal PC. Claude Code drafts the specs and implements them; I make the decisions, and from Phase 1 I approve every change to the specs, the gates, the dependencies and everything else, except the code and tests of the packages on a list, which starts empty. Those merge without waiting for me, once every gate and Claude Code's own review have passed ([ADR-0010](docs/adr/ADR-0010-product-code-without-approval.md)). I give my approvals in my chat with Claude Code, which records them on GitHub from my account ([ADR-0008](docs/adr/ADR-0008-separation-of-duties.md)). There is one exception: from 03:07 until 09:00 UTC on 31 December 2026 I let Claude Code approve its own finished work after one more review of its own, and one pull request was merged that way. ADR-0008 describes it. Every change must also pass the gates, sabotage suite included. Decisions are recorded in [docs/adr](docs/adr).

## Contributions

This repository does not accept outside contributions. [CONTRIBUTING.md](CONTRIBUTING.md) says how to report a mistake, and how a change gets to main.

Copyright (c) 2026 Ayanda-Junior Sonamzi. All rights reserved. The code is public to read; see LICENSE.
