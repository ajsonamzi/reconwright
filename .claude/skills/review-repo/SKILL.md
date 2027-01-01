---
name: review-repo
description: Review the whole reconwright repository, not one change. Run it every week, when the daily "repository" workflow says that a review is due, and when the owner asks for a review of the repository. Finds what is wrong on main, opens a pull request for each problem that no open pull request fixes yet, and posts the record that the workflow looks for.
---

# Review the whole repository

Follows docs/specs/SPEC-0009-repository-review.md. The review of a pull request sees one change. This one looks for what no change shows: rules with a gap between them, statements that are no longer true, and a world outside that moved on.

The limits and the words "important" and "minor" are those of [review-pr](../review-pr/SKILL.md).

## 1. Fix what is being reviewed

1. Get main as it is now in a folder of its own, outside the working folder. That one may hold another branch, with other rules:

   ```bash
   git fetch origin main
   git worktree add --detach <folder> origin/main
   ```

   Read the files there and start every command of this review there. A command doesn't always remember the folder of the one before it, so name the folder each time. Change nothing there: fixes are made in the working folder. Then read this procedure, review-pr and the checklist again as they are there, because the ones you started from may be another branch's.

2. This prints the last record that counts, what was deleted since then, the files to read, and the first lines of the new record. It refuses to run unless that folder holds main as it is now. If main has just moved on, run `git checkout --detach origin/main` in that folder and try again.

   ```bash
   GITHUB_API_URL=https://api.github.com GITHUB_REPOSITORY=ajsonamzi/reconwright GITHUB_TOKEN=$(gh auth token) \
     node gates/scripts/prepare-review.mjs
   ```

3. The commit in those lines is what gets reviewed. If main has moved on by the time you post the record, that is fine: the next review reads what came after.
4. List the open pull requests, and what each one fixes.

## 2. Look at what changed outside

- The newest runs of every workflow on main: none red, none missing for longer than its schedule, and the planned ones in the owner's name, because that is whom GitHub tells when one fails.
- The open alerts of Dependabot, code scanning and secret scanning.
- `minimumReleaseAgeExclude` in pnpm-workspace.yaml: an entry goes once its release is seven days old.
- What Dependabot doesn't watch: `.node-version` and the tools in `gates/tools/`. Is there a newer release that is at least seven days old? A new major version of Node also needs a new limit for `@types/node` in `.github/dependabot.yml`.
- "Repository settings" in docs/GATES.md against GitHub, with the owner's login and without changing anything.
- The dates in docs/FREE-TIER.md: read a fact again once it is three months old.

## 3. Read

1. Read every file on the list in full, and ask of each deleted one what it guarded. A review that skips a file doesn't count.
2. Go through the [checklist](../review-pr/checklist.md), and ask two more questions. Of every check: how could it pass although the thing it guards against is there? Of every statement: what shows that it is still true?
3. Go back to the lines and confirm each problem. Reproduce it where you can, and drop what doesn't hold up.
4. Look again at every problem that the last record leaves open, and ask the owner about those that it only counts. A problem stays open until main has the fix, also when a pull request with the fix is waiting.

## 4. Fix

1. Could an outsider use a problem against the repository or its readers? Then tell the owner in chat first, with the fix you propose, and wait. Until main has the fix, describe it nowhere in public unless the owner says so: not in a branch, a pull request or the record.
2. If an open pull request fixes a problem already, name it in the record and do nothing else.
3. Otherwise open a pull request, one for each subject and the important ones first, and take it through review-pr.
4. The owner approves each one that ADR-0010 doesn't let merge without that. The review itself gives no right to merge.

## 5. Post the record

Post it as the project's GitHub App, as a comment on the reviewed commit, in the form that SPEC-0009 gives. Its numbers hold every problem that main still has, those of earlier reviews included. The App's newest comment on a commit is the one that the daily check goes by, so post nothing else that way.

Then get main as it is by now in the same folder, with `git fetch origin main` and `git checkout --detach origin/main`, and run `node gates/scripts/check-repository.mjs` there, with the same three variables as in step 1. It answers as the daily check will, and says why a record doesn't count. After that, run `git worktree remove <folder>` in the working folder.

If important problems are still open, the daily check stays red until main has the fixes. Then start again at step 1.

## 6. Tell the owner

The commit, what was read, what was found, the pull requests that were merged without the owner's approval (ADR-0010), those that wait for it with the most important one first, every problem that the record only counts, and what couldn't be checked.
