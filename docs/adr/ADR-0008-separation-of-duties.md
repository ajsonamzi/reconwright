# ADR-0008: A GitHub App opens the pull requests, the owner approves them in chat

- Status: accepted, in force since 18 December 2026
- Date: 18 December 2026, approval in chat added the same day; one exception added on 31 December 2026. [ADR-0010](ADR-0010-product-code-without-approval.md) ends the approval of some product code
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

GitHub doesn't let the author of a pull request approve it. If Claude Code opens pull requests under the owner's account, the owner can never give the required approval, and a required review would block every change.

## Decision

A free GitHub App, owned by the owner and installed on this repository only, pushes branches and opens pull requests. The owner approves as code owner. Commits keep the owner as their author.

- **Permissions:** contents, pull requests and workflows (read and write); checks and actions (read). Nothing else: the App can't change settings or the ruleset.
- **Key:** the App's private key stays on the owner's PC, outside this repository and outside any synced folder. Tokens made from it last one hour.
- **Ruleset:** one approval, from a code owner, given after the latest push, with no bypass for anyone. Once ADR-0010 is in force, it asks for the code owner's approval only, so not for the code and tests of the packages listed in CODEOWNERS.

## Approval in chat

The owner gives each approval in the chat with Claude Code, and Claude Code records it on GitHub from the owner's account. The rules, with the one exception described below:

- The approval names the pull request, for example "approve #4". A general yes to other work isn't an approval.
- It covers the exact commit Claude Code last reported to the owner. Any later push needs a new approval.
- The review on GitHub says that the owner approved in chat and that Claude Code recorded it. Since ADR-0010 its text also gives the full SHA of the approved commit, because GitHub moves an approval along with a push that leaves the files the same.
- Claude Code never approves without that message.

**What this gives up.** Claude Code can act both as the App and as the owner, so GitHub can't prove that a person approved. The ruleset still makes sure that every required check passed and, for every file but the code and tests of the packages listed in CODEOWNERS, that an approval was recorded. That the owner gave it rests on the rules above, not on GitHub. The owner chose this over clicking approve on GitHub, which Claude Code recommended.

Pull request 3 was approved by the owner directly on GitHub, before this change.

## One exception, on 31 December 2026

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

Where another file here says that the owner reviews or approves every change, every spec or every gate, #19 is the exception, and so are the code and tests of the packages that ADR-0010 allows. Where one calls the rules in `rules-on-main.json` the approved ones, it means that copy. Since 09:00 UTC that day the rules above hold again.

## Before the App existed

The two Phase 0 pull requests were opened under the owner's account, because the App was set up after the repository. They passed every required check, but the ruleset required no approval yet. The approval rule was switched on before the first Phase 1 pull request.

## Alternative considered

An administrator bypass with a written reason in each pull request. It is simpler, but every pull request would then be an exception.
