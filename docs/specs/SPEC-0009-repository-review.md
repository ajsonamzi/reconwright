# SPEC-0009: main is looked after between pull requests

- Status: accepted when the pull request that adds it is approved. Claude Code gave that approval itself, under the exception in [ADR-0008](../adr/ADR-0008-separation-of-duties.md)
- Checks: the daily run of `.github/workflows/checks.yml`, and `.github/workflows/repository.yml` with `gates/scripts/check-repository.mjs` and its rules in `repository-rules.mjs`
- Procedure: `.claude/skills/review-repo/SKILL.md`

## Why

The checks of a pull request see one change, on one day. Main can go wrong without any change: a vulnerability becomes known, a rule is switched off on GitHub's website, a statement stops being true. And a gap between two rules shows in no single change.

On 31 December 2026 this happened. Two vulnerabilities had become known in a package on main, and that showed only when the next pull request failed its checks ([#17](https://github.com/ajsonamzi/reconwright/pull/17)).

## What runs, and when

| What | Planned for, in UTC | What it can find |
| --- | --- | --- |
| Every check in `checks.yml`, the sabotage suite included | daily, 03:23 | a new vulnerability, or a runner or service that changed |
| `repository`: the rules on main, and the last review | daily, 03:47 | a rule that is switched off, changed or new; a review that is overdue or left something important open |
| A review of the repository by Claude Code | every seven days; nothing starts it by itself yet | what no check was built for |

No pull request waits for any of these. GitHub starts a planned run when it has room: at the end of December 2026 the nightly Scorecard run here came five to seven hours late.

A failed run shows on the Actions page. GitHub also tells the account that last changed the schedule or switched the workflow on, unless that account doesn't want to know ([Notifications for workflow runs](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs), read 31 December 2026). The project's App merges the pull requests here, so that account can be the App. So look at whose name the planned runs carry, after a merge that changes a schedule and in each weekly review. If it isn't the owner's, the owner switches the workflow off and on once.

## The rules on main

`gates/settings/rules-on-main.json` holds the rules that must be in force on main, as GitHub's API lists them for the branch. The check fails if one of them is missing or if there is a new one. It also fails if a setting differs, and says which. The order doesn't count. If GitHub adds a setting to a rule, that is a difference too, so that somebody looks at it.

## The review

Each review reads every file that changed on main since the last one, and one of four parts of the repository. The parts take turns, so any four reviews in a row read everything, however many files are added and however late a review is. The first review reads all four parts. Which part a file is in follows from its name, so a new file moves no other, and a script and the test of the same name stay together, as do the files of one sabotage case.

`gates/scripts/prepare-review.mjs` prints what a review starts from: the last record that counts, what was deleted since then, the files to read, and the first lines of the new record. It looks at the repository it is in, wherever it is started, and refuses to run if that holds anything other than main as it is now. So no branch's own rules pick what is read. It leaves out `pnpm-lock.yaml`, because the dependency checks read every line of that ([SPEC-0004](SPEC-0004-dependency-checks.md)). The review also looks at alerts, exceptions that have run out, tools that Dependabot doesn't watch, and the settings on GitHub.

Each problem it finds gets a pull request, unless an open one fixes it already. Those pull requests are reviewed like any other ([SPEC-0002](SPEC-0002-pull-request-review.md)), and approved by the owner unless they may merge without that ([ADR-0010](../adr/ADR-0010-product-code-without-approval.md)).

A problem that an outsider could use against the repository or its readers goes to the owner first, in chat. Until main has the fix, nothing public describes it, unless the owner decides otherwise. That goes for the record and for the pull request.

## The record

The project's GitHub App posts the record as a comment on the reviewed commit. That needs no pull request, and GitHub puts the date on it. It holds these lines, each once:

```text
Repository review
Commit: <full SHA of the commit of main that was reviewed>
Part: <the part that was read: a number from 1 to 4, or all>
Files read: <number of files on the list> of <the same number, because all of them must be read>
Found: <problems found>
Open important: <important problems that main still has>
Open minor: <minor problems that main still has>
Pull requests: <the ones that fix what was found, or none>
```

Below them it says in plain words what was looked at, and lists every open problem. A problem of an earlier review stays open, and in the numbers, until main has the fix. One that only the owner may know is in the numbers, but isn't described.

A comment by the App counts as a record if all these lines are right, if it stands on the commit it names and that commit is on main, and if it names the part whose turn it was, or all. For the next review, a comment that doesn't count is as good as none: it starts from the last record that counts, and the same part is up again.

The daily check wants four things:

- The App's newest comment on a commit counts.
- It is at most eight days old.
- No change on main has waited for a review for more than eight days.
- The newest record leaves no important problem open. So the check stays red until main has the fix and another review has read it.

## What this doesn't prove

- That the review was good, or that the files it counts are the ones on its list. As with a pull request, Claude Code writes the record itself.
- Anything about settings that only an administrator can read, such as who may bypass the rules. The weekly review compares those with [GATES.md](../GATES.md), with the owner's login.
- That a scheduled run takes place. GitHub can delay or drop one when it is busy, and switches the schedules of a public repository off after 60 days without activity ([Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), read 31 December 2026). The weekly review looks for missing runs.

## How it is tested

- `gates/scripts/repository-rules.test.mjs` tests the rules, and that the listed rules for main require exactly the checks that `pipeline-rules.mjs` names.
- `gates/scripts/check-repository.test.mjs` runs the check against a stand-in for GitHub, and `gates/scripts/prepare-review.test.mjs` prepares reviews of a small repository.
- Sabotage case 137 lets a review count for months, and case 138 lets the settings of the rules on main differ from the listed ones.
