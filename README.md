# reconwright

AI-assisted payment reconciliation on synthetic data, with checks at every layer.

**Status: Phase 0, foundations.** The pipeline, the gates and the sabotage suite exist. The reconciliation engine arrives in Phase 1. No numbers are claimed until the repo's own benchmark measures them.

## What it will do

reconwright matches bank statement lines to what is owed (synthetic customer invoices and insurance premiums). Rules settle what they can. A language model is asked only about what the rules can't settle, and it can suggest but never decide: a match is posted automatically only when every guard passes, and everything else goes to a person. Every run is idempotent, and the audit trail is a tamper-evident hash chain.

## How it is checked

Every pull request runs eleven layers of checks, from pipeline policy (L0) to resilience (L10), listed in [docs/GATES.md](docs/GATES.md). A check counts only once it has been seen to fail: the sabotage suite breaks the repo on purpose, one case at a time, and each case must be caught by the check it names.

## How it stays free

It runs at R0: tests and benchmarks on GitHub Actions, a demo on Cloudflare's free plan with no payment method on file, and nothing paid without an approved cost record. The free-tier facts it relies on, with sources and the date checked, are in [docs/FREE-TIER.md](docs/FREE-TIER.md).

## How it is built

Built with Claude Code, on my personal PC. I write the specs and make the decisions, Claude Code implements, and every change must pass the gates (sabotage suite included). From Phase 1, I also review and approve each pull request. Decisions are recorded in [docs/adr](docs/adr).

## Contributions

This repository does not accept outside contributions.

Copyright (c) 2026 Ayanda-Junior Sonamzi. All rights reserved. The code is public to read; see LICENSE.
