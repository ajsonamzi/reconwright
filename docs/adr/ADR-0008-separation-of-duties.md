# ADR-0008: A GitHub App opens the pull requests, the owner approves them in chat

- Status: accepted, in force since 18 December 2026
- Date: 18 December 2026, approval in chat added the same day; two exceptions added on 31 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

GitHub doesn't let the author of a pull request approve it. If Claude Code opens pull requests under the owner's account, the owner can never give the required approval, and a required review would block every change.

## Decision

A free GitHub App, owned by the owner and installed on this repository only, pushes branches and opens pull requests. The owner approves as code owner. Commits keep the owner as their author.

- **Permissions:** contents, pull requests and workflows (read and write); checks and actions (read). Nothing else: the App can't change settings or the ruleset.
- **Key:** the App's private key stays on the owner's PC, outside this repository and outside any synced folder. Tokens made from it last one hour.
- **Ruleset:** one approval, from a code owner, given after the latest push, with no bypass for anyone.

## Approval in chat

The owner gives each approval in the chat with Claude Code, and Claude Code records it on GitHub from the owner's account. The rules, with the two exceptions described below:

- The approval names the pull request, for example "approve #4". A general yes to other work isn't an approval.
- It covers the exact commit Claude Code last reported to the owner. Any later push needs a new approval.
- The review on GitHub says that the owner approved in chat and that Claude Code recorded it.
- Claude Code never approves without that message.

**What this gives up.** Claude Code can act both as the App and as the owner, so GitHub can't prove that a person approved. The ruleset still makes sure that every required check passed and that an approval was recorded for the latest push. That the owner gave it rests on the rules above, not on GitHub. The owner chose this over clicking approve on GitHub, which Claude Code recommended.

Pull request 3 was approved by the owner directly on GitHub, before this change.

## The first exception, on 31 December 2026

At 03:07 UTC the owner told Claude Code in chat to review its finished work strictly once more and, if it passed, to approve it itself, until 09:00 UTC that day. For what was approved that way, none of the four rules above held in full. A later push would still have needed a new approval.

| Rule | What applied instead |
| --- | --- |
| The approval names the pull request | The instruction covered any finished work of Claude Code's own, also when it changed gates or workflows |
| It covers the commit last reported to the owner | It covered the exact commit that the extra review had read. The owner hadn't seen it |
| The review on GitHub says that the owner approved in chat | It says that Claude Code approved under this instruction, and that the owner hadn't read the commit |
| Claude Code never approves without that message | The one instruction stood in for a message for each pull request |

**What it took.** First the usual review, with nothing important open. Then one more review of the whole change at level `high`, on the commit to be approved, that found nothing important either. Claude Code did both, so nobody else looked at the change before the merge. Costs, changes to GitHub's own settings, open decisions and this note still waited for the owner.

**What was merged that way.** One pull request, [#19](https://github.com/ajsonamzi/reconwright/pull/19). Its review record covers the usual review and lists four small open problems, which the owner couldn't accept before the merge. The extra one has no record of its own: only the approval mentions it.

**What was missing.** [Every file that #19 changed](https://github.com/ajsonamzi/reconwright/pull/19/files) went to main without the owner's review: workflows, gate scripts, [SPEC-0009](../specs/SPEC-0009-repository-review.md), a review procedure and `gates/settings/rules-on-main.json` among them. For such changes the specs rely on the owner's review, [SPEC-0003](../specs/SPEC-0003-pipeline-policy.md) above all, and there was none. SPEC-0009 calls itself accepted because its pull request was approved, and that approval was this one. The JSON file is a copy of the rules that GitHub enforced on main at the time. The owner hadn't checked it before the merge.

**Since then.** Later on 31 December 2026 the owner said in chat that they have read #19 on main, and Claude Code recorded that in [a comment on #19](https://github.com/ajsonamzi/reconwright/pull/19#issuecomment-8250480272). It came after the merge, so it doesn't replace the review that was missing. [#22](https://github.com/ajsonamzi/reconwright/pull/22) fixed the four small problems. What the owner wants different is changed in a new pull request.

Where another file here calls the rules in `rules-on-main.json` the approved ones, it means that copy. From 09:00 UTC that day the rules above held again, until the second exception.

## The second exception, from 31 December 2026

At 13:00 UTC that day the owner told Claude Code in chat to go on as in the first exception. So the table above applies again, and so does what it took: the usual review, then one more of the whole change at level `high` on the commit to be approved, both with nothing important open.

- **What still waits for the owner:** Dependabot's pull requests and anything else that isn't Claude Code's own; costs, deploys and changes to GitHub's own settings; open decisions, and so every new or changed ADR, this one included; a change to how pull requests are reviewed, so to [SPEC-0002](../specs/SPEC-0002-pull-request-review.md) or the review procedure; a change that lets a gate accept more than before, such as a longer allowlist, and every other exception that a file here leaves to the owner; and a problem that an outsider could use.
- **What goes in without the owner's review:** the rest of Claude Code's own finished work, also a stricter or repaired gate, or a workflow. The specs rely on that review where no check can see a mistake, and here it comes only afterwards.
- **How long:** the owner named no end. It starts when this note is on main. It ends when the owner says so in chat, and at 10:00 UTC on 1 January 2027 at the latest, a limit that Claude Code set itself. After that no approval given this way counts any more. Claude Code dismisses those whose pull request isn't merged yet, and the rules above hold again.
- **What shows it:** each approval given this way says so on its pull request, with what the extra review found. A spec in such a pull request says so at its status. After the end, a change to this note lists the pull requests, and the owner is asked to read them, with the minor problems that they left open.

Where another file here says that the owner reviews or approves every change, every spec or every gate, #19 and the pull requests of the second exception are left out.

## Before the App existed

The two Phase 0 pull requests were opened under the owner's account, because the App was set up after the repository. They passed every required check, but the ruleset required no approval yet. The approval rule was switched on before the first Phase 1 pull request.

## Alternative considered

An administrator bypass with a written reason in each pull request. It is simpler, but every pull request would then be an exception.
