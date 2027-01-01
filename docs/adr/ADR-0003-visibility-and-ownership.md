# ADR-0003: Public repository, all rights reserved

- Status: accepted
- Date: 10 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

The repository must be public: that makes it a work sample anyone can read, and on GitHub Free it unlocks free standard Actions runners, enforced rulesets, environments with required reviewers, CodeQL, and secret scanning with push protection ([FREE-TIER.md](../FREE-TIER.md)). I also want to keep full ownership of it.

Public isn't open source. Code is open source only when a licence grants others the right to use it. GitHub's licensing docs say that without a licence, "you retain all rights to your source code", and that other GitHub users may view and fork a public repository.

## Decision

1. The repository is public, with an explicit all-rights-reserved [LICENSE](../../LICENSE). It grants no rights beyond GitHub's view-and-fork right, disclaims warranty, says the software is demonstration software on synthetic data, and says the repository does not accept outside contributions.
2. No open-source licence anywhere. Every package.json has `"license": "UNLICENSED"` and `"private": true`.
3. The README ends with the copyright line.
4. No outside contributions. Pull requests come from the owner or from the project's own GitHub App ([ADR-0008](ADR-0008-separation-of-duties.md)). The only exception is Dependabot's version bumps, and they pass every check like any other change.
5. Dependencies may use only these licences: MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD, CC0-1.0 and BlueOak-1.0.0. Anything else needs the owner's approval first, and copyleft licences (GPL, LGPL, AGPL) are never allowed. [ADR-0009](ADR-0009-two-more-licences.md) added BlueOak-1.0.0 and made one exception.
6. Nothing from any private project enters this repository. The synthetic domains are customer invoices and insurance premiums.

## How it is enforced

- **Ownership check (L6):** LICENSE must be byte for byte identical to `gates/ownership/LICENSE.txt`, which sits under CODEOWNERS. It also fails on any package.json that isn't UNLICENSED and private, a README without the copyright line, any other licence file, open-source licence text anywhere, and any funding file or donation link. Sabotage cases 16a, 16b and 16c prove it fails.
- **Licence allowlist (L6):** fails on any dependency outside the list above ([SPEC-0004](../specs/SPEC-0004-dependency-checks.md)), apart from the exception. Sabotage cases 17 and 50 prove it fails.
- **CODEOWNERS:** the owner approves every change, except to the code and tests of some packages ([ADR-0010](ADR-0010-product-code-without-approval.md)).

## Consequences

- Anyone can read the code, and some may copy it unlawfully. Enforcing copyright costs money. For a generic engine that risk is small, and it is the price of a public work sample.
- A licence can be added later (for example a non-commercial one), but one granted can't be withdrawn from versions already published. Changing the licence needs a new ADR.
