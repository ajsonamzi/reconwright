# ADR-0006: No income until the money gate opens

- Status: accepted
- Date: 10 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Decision

This is a demonstration project and earns nothing of any kind, until the owner opens this gate in a new ADR.

Until then, the repository contains no:

- payment code or payment provider integration;
- pricing page or paid tier;
- FUNDING.yml, Sponsors button or donation link.

Phase 5 (money) stays locked. When the gate opens, the work covers only what the owner asks for, recorded in a new ADR.

## How it is enforced

- The ownership check (L6) fails on any FUNDING.yml, any `funding` field in a package.json, and links to common donation and sponsorship sites. Sabotage case 16c proves it.
- Tiers T2 and T3, which cost money, are blocked by policy unless `gates/cost-approvals/` holds an entry with the amount in rand a month, the start date and the owner's written approval (from Phase 4, when the policy checks arrive).
- Any foreseeable cost, even a few cents, stops the work until the owner approves that specific cost.
