# ADR-0009: Two more licences for development tools

- Status: accepted
- Date: 28 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

Phase 1 needs a linter, a mutation testing tool and a dependency checker. In a trial on 28 December 2026 the planned tools resolved to 377 npm packages. Four of them have a licence outside the list in [ADR-0003](ADR-0003-visibility-and-ownership.md):

| Package | Licence | Needed by |
| --- | --- | --- |
| `minimatch` | BlueOak-1.0.0 | ESLint, Stryker |
| `@isaacs/nonrecursive-glob-match` | BlueOak-1.0.0 | ESLint, Stryker |
| `graceful-fs` | BlueOak-1.0.0 | dependency-cruiser |
| `caniuse-lite` | CC-BY-4.0 | Stryker |

- [BlueOak-1.0.0](https://blueoakcouncil.org/license/1.0.0) is permissive. It asks that anyone who gets a copy of the software also gets the licence or a link to it. The [SPDX licence list](https://spdx.org/licenses/BlueOak-1.0.0.html) marks it as OSI approved.
- [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/) allows any use, also commercial, with credit to the source. It is meant for content, and here it covers a table of browser data.

Neither is copyleft. All pages were read on 28 December 2026.

## Decision

1. BlueOak-1.0.0 joins the approved list in ADR-0003.
2. The package `caniuse-lite` may have the licence CC-BY-4.0. No other package may.

## Consequences

- The licence check accepts these four packages and still refuses every other licence. Sabotage case 50 adds a different package under CC-BY-4.0 and proves it fails.
- The check doesn't know whether a package is only a development tool. If one of these four ever ships with the product, it has to carry the licence text or the credit it asks for.
- Without this, mutation testing, linting and the dependency rules would each need another tool.
