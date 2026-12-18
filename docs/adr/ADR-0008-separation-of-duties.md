# ADR-0008: A GitHub App opens the pull requests, the owner approves them in chat

- Status: accepted, in force since 18 December 2026
- Date: 18 December 2026, approval in chat added the same day
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

GitHub doesn't let the author of a pull request approve it. If Claude Code opens pull requests under the owner's account, the owner can never give the required approval, and a required review would block every change.

## Decision

A free GitHub App, owned by the owner and installed on this repository only, pushes branches and opens pull requests. The owner approves as code owner. Commits keep the owner as their author.

- **Permissions:** contents, pull requests and workflows (read and write); checks and actions (read). Nothing else: the App can't change settings or the ruleset.
- **Key:** the App's private key stays on the owner's PC, outside this repository and outside any synced folder. Tokens made from it last one hour.
- **Ruleset:** one approval, from a code owner, given after the latest push, with no bypass for anyone.

## Approval in chat

The owner gives each approval in the chat with Claude Code, and Claude Code records it on GitHub from the owner's account. The rules:

- The approval names the pull request, for example "approve #4". A general yes to other work isn't an approval.
- It covers the exact commit Claude Code last reported to the owner. Any later push needs a new approval.
- The review on GitHub says that the owner approved in chat and that Claude Code recorded it.
- Claude Code never approves without that message.

**What this gives up.** Claude Code can act both as the App and as the owner, so GitHub can't prove that a person approved. The ruleset still makes sure that every required check passed and that an approval was recorded for the latest push. That the owner gave it rests on the rules above, not on GitHub. The owner chose this over clicking approve on GitHub, which Claude Code recommended.

Pull request 3 was approved by the owner directly on GitHub, before this change.

## Before the App existed

The two Phase 0 pull requests were opened under the owner's account, because the App was set up after the repository. They passed every required check, but the ruleset required no approval yet. The approval rule was switched on before the first Phase 1 pull request.

## Alternative considered

An administrator bypass with a written reason in each pull request. It is simpler, but every pull request would then be an exception.
