# SPEC-0003: the pipeline policy

- Status: accepted when the pull request that adds it is approved
- Check: `pipeline-policy` (L0), script `gates/scripts/check-pipeline.mjs`, rules `gates/scripts/pipeline-rules.mjs`

## Why

A workflow can run code with secrets, spend money and report a check as passed. The policy keeps every workflow to a few rules. Its first version looked for words line by line, and YAML has many ways to write the same thing, so a rule could be got round by writing the workflow in an unusual way. Blocking each trick left the next one open. Now a workflow may only use plain YAML that the check reads in full, and everything else fails.

## Plain YAML

Every file in `.github/workflows/` is read. It holds ordinary characters only: printable ASCII and line feeds. No tab, no carriage return, no backslash and no other character. Each line is one of these:

| Line | Example |
| --- | --- |
| Blank, or a comment | `# why` |
| A key | `steps:` |
| A key and a value | `runs-on: ubuntu-24.04` |
| A list item, with a value or with a key as above | `- run: exit 0` |

A comment may follow any of them. A key is letters, digits, `-` and `_`, without quotes. A value is one of:

- plain text that starts with a letter, a digit, `_`, `.`, `/` or `$`;
- text in double quotes, closed on the same line, that doesn't start with `{` or `[`;
- a list of plain words on one line, such as `[main, next]`;
- `{}`.

A value ends on its own line, so a line may not be indented under a key or an item that already has one. This leaves out one-line `{ ... }` blocks, aliases, tags, single quotes and blocks of text. A script that needs more than one line goes in `gates/`.

## Rules

The rules list what a workflow may hold, and everything else fails. The lists are in `pipeline-rules.mjs` and hold only what is in use, so a new key, trigger or action needs a change there, which the owner reviews.

1. **Keys.** Only the listed keys stand at the top level, in a job and in a step, and none stands twice at the top or in a job. So there is no `if` or `continue-on-error`, which could make a check pass without running, and no `container` or `services`, whose images nobody checks.
2. **Triggers.** Only `pull_request`, `pull_request_review`, `push` and `schedule`, each on its own line. `pull_request_target` is out because it runs with secrets on a pull request from anyone.
3. **Actions.** Every `uses` names a listed action by its full commit SHA. So there are no local actions, no Docker images and no workflows from other repositories.
4. **Permissions.** They are set at the top, where they are `{}` or entries that are each `read` or `none`. A job may raise only `security-events` to `write`.
5. **Runners.** Every `runs-on` is `ubuntu-24.04` or `ubuntu-latest`. Larger runners are billed.
6. **Check names.** Each required check's name stands once in its own workflow and in no other, also as part of a longer value. A job whose key is such a name must have it as its name too. A test compares the list with [GATES.md](../GATES.md). Comments don't count.
7. **CODEOWNERS.** Every line is blank, a comment, or a path that starts with `/` and the owner alone. `/.claude/`, `/.github/`, `/docs/specs/`, `/gates/` and `/infra/` each have a line, and so do the files that decide what pnpm installs and from where: `/pnpm-lock.yaml`, `/pnpm-workspace.yaml`, `/**/package.json` and `/**/.npmrc`. GitHub uses the last line that matches a file, so one later line could undo an earlier one.

The check also fails if it finds no workflow.

## What this doesn't prove

- What a job's commands do. A `run` line can start anything, or pass without checking anything.
- What a listed action does. A pinned action can itself use one that isn't pinned.
- A job's name that is put together while the workflow runs, as `codeql.yml` does with its matrix.

The code owner's review covers all three.

## How it is tested

- `gates/scripts/pipeline-rules.test.mjs` holds workflows that must pass and workflows that must fail, each with its reason.
- Sabotage cases 09, 18, 35 to 37 and 39 to 45 break a workflow or CODEOWNERS and expect this check to fail.
