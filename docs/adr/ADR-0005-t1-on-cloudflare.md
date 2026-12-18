# ADR-0005: Tier T1 runs on Cloudflare Workers Free, with no payment method

- Status: accepted
- Date: 10 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

Tier T1 is a public, rate-limited demo API on synthetic data. It must cost R0, and it must stay R0 even if a provider changes its free plan. GitHub Actions can't host it: GitHub's terms allow Actions only for developing and testing the software ([FREE-TIER.md](../FREE-TIER.md), fact 3).

## Decision

T1 runs on Cloudflare Workers Free and the Workers AI free allowance, and the Cloudflare account never has a payment method.

- Only Workers and Workers AI. If any product or setting asks for a card or a paid plan, the work stops and goes to the owner.
- Only Workers AI models available on the free plan. Cloudflare lists some models that need a paid billing method; those are never used.
- The free workers.dev address. No domain is bought.
- Synthetic data only, and a rate limit in front of every endpoint.

## Why

Cloudflare documents that the free plan stops instead of billing: past 100,000 requests a day a Worker returns error 1027, and Workers AI on the free plan has no paid overage past 10,000 neurons a day ("N/A - Upgrade to Workers Paid"). With no card on file there is nothing to charge, so the worst case if Cloudflare changed its plan is that the demo stops, not a bill.

## Alternatives considered

- **AWS serverless:** an AWS account needs a card on file, and budget alerts act on billing data that lags by hours, so a cap can be overshot. AWS stays for tier T2, behind an approved cost record ([ADR-0006](ADR-0006-money-gate.md), docs/GATES.md).
- **GitHub Pages:** static only, and Pages may not host commercial software as a service. Pages hosts the dashboard, not the API.

## Consequences

- The free plan's limits shape the design: 10 ms of CPU time per request, 100,000 requests a day, and 10,000 neurons a day. The T1 gate includes a load test at the expected peak, and the demo degrades to "try again tomorrow" rather than scaling.
- Cloudflare's docs pages read on 10 December 2026 don't say outright that sign-up needs no card. The sign-up (Phase 4) confirms it, and stops if a card is asked for.
