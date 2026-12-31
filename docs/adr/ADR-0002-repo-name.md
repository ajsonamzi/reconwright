# ADR-0002: Repository name

- Status: accepted
- Date: 10 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Decision

The repository and the product are called **reconwright**: "recon", short for reconciliation, and "wright", a maker. The repository is github.com/ajsonamzi/reconwright.

## Checks run on 10 December 2026

The question was whether the name is an obvious existing product or trademark.

| Where | What was found |
| --- | --- |
| Web search for "reconwright" | No product, company or project by that name |
| Web search for a reconciliation software trademark of that name | None. The nearest names are different words (for example Reconwizz, a reconciliation platform) |
| npm, PyPI, crates.io | No package called reconwright |
| GitHub | No repository, user or organisation called reconwright |
| reconwright.com | Registered on 1 October 2026 through a hosting company, with no website answering. The owner and purpose are unknown |
| reconwright.dev, reconwright.ai | No registration record |
| reconwright.io, reconwright.co.za | Don't resolve. Whether they are registered wasn't established |

The "-wright" ending is shared with Playwright (a browser testing framework) and Shipwright (a container build framework). Both have a different first word and do different things, so in my judgement confusion is unlikely. This is not legal advice.

## Limits and risks

- A web search is not a trademark search. Before any commercial use, search the formal registers of the countries concerned (for example at the USPTO and the EUIPO), or ask a lawyer.
- Someone holds reconwright.com. If they launch a product with this name, renaming may become necessary. This repo never buys a domain (free-mode rule), so the demo uses the free workers.dev address ([ADR-0005](ADR-0005-t1-on-cloudflare.md)).
