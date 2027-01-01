# ADR-0004: Built with Claude Code, and said so

- Status: accepted
- Date: 10 December 2026, method reworded 18 December 2026, one exception added 31 December 2026, approval of product code changed by ADR-0010
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Decision

The README and docs/BUILD-METHOD.md (Phase 1) say plainly that this project is built with Claude Code, on my personal PC, with my personal accounts.

The method:

1. Claude Code drafts each spec, and I approve it. I make the decisions: every choice a spec doesn't fix is raised as a decision for me, not picked silently.
2. Claude Code implements the specs, one small pull request per step.
3. Every change must pass every gate in [GATES.md](../GATES.md), the sabotage suite included. A gate is never weakened to get a green build: no inline suppressions, no skipped tests, no lowered thresholds. A genuine exception needs an ADR I approve first.
4. From Phase 1, I approve each pull request before it merges, except one that changes only the code and tests of the packages listed in CODEOWNERS, under the conditions of ADR-0010 ([ADR-0010](ADR-0010-product-code-without-approval.md)). I give the approval in my chat with Claude Code, which records it on GitHub from my account ([ADR-0008](ADR-0008-separation-of-duties.md)). One pull request, on 31 December 2026, was approved by Claude Code itself, together with the spec in it. ADR-0008 describes that exception. The two Phase 0 pull requests that set up the pipeline were merged on my instruction once every check was green, without that enforced approval.

Commit messages carry no AI attribution lines (no Co-Authored-By trailers). The statement lives in the docs, once, and the history stays clean.

## Rules for how the project describes itself

- Factual and specific, with no hype.
- Only measured numbers, for example pull request counts, gate results and sabotage cases caught, each with the command that reproduces it.
