# ADR-0004: Built with Claude Code, and said so

- Status: accepted
- Date: 10 December 2026, method reworded 18 December 2026, two exceptions added 31 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Decision

The README and docs/BUILD-METHOD.md (Phase 1) say plainly that this project is built with Claude Code, on my personal PC, with my personal accounts.

The method:

1. Claude Code drafts each spec, and I approve it. I make the decisions: every choice a spec doesn't fix is raised as a decision for me, not picked silently.
2. Claude Code implements the specs, one small pull request per step.
3. Every change must pass every gate in [GATES.md](../GATES.md), the sabotage suite included. A gate is never weakened to get a green build: no inline suppressions, no skipped tests, no lowered thresholds. A genuine exception needs an ADR I approve first.
4. From Phase 1, I approve each pull request before it merges. I give the approval in my chat with Claude Code, which records it on GitHub from my account ([ADR-0008](ADR-0008-separation-of-duties.md)). There are two exceptions, begun on 31 December 2026, in which I let Claude Code approve its own finished work, specs included. ADR-0008 describes them and says when they end. The two Phase 0 pull requests that set up the pipeline were merged on my instruction once every check was green, without that enforced approval.

Commit messages carry no AI attribution lines (no Co-Authored-By trailers). The statement lives in the docs, once, and the history stays clean.

## Rules for how the project describes itself

- Factual and specific, with no hype.
- Only measured numbers, for example pull request counts, gate results and sabotage cases caught, each with the command that reproduces it.
