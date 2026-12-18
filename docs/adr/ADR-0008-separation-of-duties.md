# ADR-0008: A GitHub App opens the pull requests, the owner approves them

- Status: accepted, in force from Phase 1
- Date: 18 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

GitHub doesn't let the author of a pull request approve it. If Claude Code opens pull requests under the owner's account, the owner can never give the required approval, and a required review would block every change.

## Decision

A free GitHub App, owned by the owner and installed on this repository only, pushes branches and opens pull requests. The owner reviews and approves as code owner. Commits keep the owner as their author.

- **Permissions:** contents, pull requests and workflows (read and write); checks and actions (read). Nothing else: the App can't change settings or the ruleset.
- **Key:** the App's private key stays on the owner's PC, outside this repository and outside any synced folder. Tokens made from it last one hour.
- **Ruleset:** one approval, from a code owner, given after the latest push, with no bypass for anyone.

## Until the App exists

The two Phase 0 pull requests are opened under the owner's account, because the App is set up after the repository. They still need every required check, and the ruleset requires no approval yet. The approval rule is switched on before the first Phase 1 pull request.

## Alternative considered

An administrator bypass with a written reason in each pull request. It is simpler, but every pull request would then be an exception.
