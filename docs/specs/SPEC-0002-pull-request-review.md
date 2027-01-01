# SPEC-0002: Every pull request is reviewed before it merges

- Status: accepted when the pull request that adds it is approved
- Procedure: `.claude/skills/review-pr/SKILL.md`, with its `checklist.md`
- Check: `review record`, workflow `.github/workflows/review.yml`, script `gates/scripts/check-review-record.mjs`

## Purpose

The gates catch what they were built to catch. A review looks for what nobody built a gate for. Claude Code reviews every pull request, fixes every important problem it finds, and posts a record on GitHub that also lists the minor ones left open. Only then does it ask the owner for the approval that [ADR-0008](../adr/ADR-0008-separation-of-duties.md) describes, or merge a change to nothing but the code and tests of the listed packages ([ADR-0010](../adr/ADR-0010-product-code-without-approval.md)). For [#19](https://github.com/ajsonamzi/reconwright/pull/19) alone, Claude Code gave the approval itself after the review, and the same document explains it.

## The record

The project's GitHub App posts the record as a review comment on the pull request's latest commit. It holds these lines, each once:

```text
Review record
Commit: <full SHA of the commit that was reviewed>
Rounds: <how many times the change was reviewed>
Files read: <number read> of <number changed>
Found: <problems found, all rounds>
Open important: <problems left that should stop a merge>
Open minor: <problems left that needn't stop a merge>

Spec: <what was checked, or why it doesn't apply>
Correctness: <the same>
Security and privacy: <the same>
Design: <the same>
Tests and gates: <the same, with how many deliberate breaks the tests caught>
Claims: <the same>
Operations: <the same, with what merging sets off>
Cost and licences: <the same>
```

Two lines are needed only sometimes: `Not read`, which names any file that wasn't read and why, and `Size`, which says why a change of more than 600 lines wasn't split.

Below them, the record lists every open problem in plain words, and anything that couldn't be checked.

## What the check requires

- The App posted the record, as a comment, on the pull request's latest commit.
- `Commit` is that same commit. Any push needs a new record.
- `Rounds` is at least 1, and `Open important` is 0.
- `Files read` matches the number of changed files on GitHub, and isn't 0.
- Every area has a line that isn't empty, so a skipped step shows.
- The two extra lines are there when they are needed.
- The owner has approved the commit, if the App didn't open the pull request, if it has more than one commit, or if the record has a `Not read` line. Everywhere else the code owner's review stops a merge, but not for the code of a listed package ([ADR-0010](../adr/ADR-0010-product-code-without-approval.md)). A pull request that the owner opened can't pass, because GitHub lets nobody approve their own. The App opens it again.
- If the owner has reviewed the pull request, with more than a comment, their newest review is an approval. It came after the record and gives the commit's full SHA in its text, because GitHub moves an approval along with a push that leaves the files the same. A dismissed review doesn't count as one: it may have been a request for changes.
- The App's newest review of the commit decides, whatever its title, and even if it has no text.
- The pull request targets main.
- The run was started for the pull request's latest commit.

A record is good if the check passes, or if all it still lacks is an approval by the owner that is newer than the record and names the commit.

The check runs when anyone posts, edits or dismisses a review. The newest run counts (GitHub's page "Troubleshooting required status checks", read 18 December 2026), and each run reads the App's record again. Until the first one GitHub shows no result. The ruleset on main has required the check since 18 December 2026, so a missing or failing one blocks the merge. A pull request that moves to main from another branch needs its record posted again, because the check failed there.

It runs the script and rules from main, so a pull request can't pass by changing them. A change to them takes effect after it is merged.

## What this doesn't prove

Claude Code writes both the change and the record. The check proves that a record exists for this exact commit, covers every area, and reports nothing important open. It can't prove that the review was good, and it doesn't notice a record that was edited after the owner's approval. A pull request could also change the workflow file itself, which GitHub takes from the pull request; that file needs the code owner's review. The name "review record" may stand once in that file and in no other workflow, so a second job can't report under that name by accident (sabotage cases 36, 37 and 39). [SPEC-0003](SPEC-0003-pipeline-policy.md) keeps workflows to plain YAML and to a list of jobs, so a name can't be written in disguise or put together while the workflow runs. A change to that list needs the code owner's review too, and so does one that keeps that check from running. Three things limit these risks: every record is public, each important problem found is fixed, with a test where one is possible, and the owner approves last, except for the code and tests of the listed packages (ADR-0010) and for [#19](https://github.com/ajsonamzi/reconwright/pull/19).

It doesn't run in GitHub Actions, because that would need a paid model API or the owner's personal login stored in a public repository.
