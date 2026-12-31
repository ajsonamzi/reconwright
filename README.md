# reconwright

AI-assisted payment reconciliation on synthetic data, with checks at every layer.

**Status: Phase 1, in progress.** The pipeline, the gates and the sabotage suite exist. The reconciliation engine is being built now. No numbers are claimed until the repo's own benchmark measures them.

## What it will do

reconwright matches bank statement lines to what is owed (synthetic customer invoices and insurance premiums). Rules settle what they can. A language model is asked only about what the rules can't settle, and it can suggest but never decide: a match is posted automatically only when every guard passes, and everything else goes to a person. Every run is idempotent, and the audit trail is a tamper-evident hash chain.

## How it is checked

Every pull request runs eleven layers of checks, from pipeline policy (L0) to resilience (L10), listed in [docs/GATES.md](docs/GATES.md). A check counts only once it has been seen to fail: the sabotage suite breaks the repo on purpose, one case at a time, and each case must be caught by the check it names.

## How it stays free

It runs at R0: tests and benchmarks on GitHub Actions, a demo on Cloudflare's free plan with no payment method on file, and nothing paid without an approved cost record. The free-tier facts it relies on, with sources and the date checked, are in [docs/FREE-TIER.md](docs/FREE-TIER.md).

## How it is built

Built with Claude Code, on my personal PC. Claude Code drafts the specs and implements them; I make the decisions and approve every change. Every change must also pass the gates, sabotage suite included. From Phase 1, I approve each pull request in my chat with Claude Code, which records the approval on GitHub from my account ([ADR-0008](docs/adr/ADR-0008-separation-of-duties.md)). There is one exception: from 05:07 until 11:00 in Johannesburg on 31 December 2026 I let Claude Code approve its own finished work after one more review of its own, and one pull request was merged that way. The same document describes it. Decisions are recorded in [docs/adr](docs/adr).

## Contributions

This repository does not accept outside contributions.

Copyright (c) 2026 Ayanda-Junior Sonamzi. All rights reserved. The code is public to read; see LICENSE.
