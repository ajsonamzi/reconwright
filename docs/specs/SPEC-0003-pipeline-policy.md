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

The rules list what a workflow may hold, and everything else fails. The lists are in `pipeline-rules.mjs` and hold only what is in use, so a new key, trigger, action or step needs a change there, which the owner reviews.

1. **Keys.** Only the listed keys stand at the top level, in a job and in a step, and none stands twice at the top or in a job. So there is no `if` or `continue-on-error`, which could make a check pass without running, and no `container` or `services`, whose images nobody checks.
2. **Triggers.** Only `pull_request`, `pull_request_review`, `push` and `schedule`, each on its own line. `pull_request_target` is out because it runs with secrets on a pull request from anyone.
3. **Actions.** Every `uses` names a listed action by its full commit SHA. So there are no local actions, no Docker images and no workflows from other repositories.
4. **Permissions.** They are set at the top, where they are `{}` or entries that are each `read` or `none`. A job may raise only `security-events` to `write`.
5. **Runners.** Every `runs-on` is `ubuntu-24.04` or `ubuntu-latest`. Larger runners are billed.
6. **Check names.** Each required check's name stands once in its own workflow and in no other, also as part of a longer value. A job whose key is such a name must have it as its name too. A test compares the list with [GATES.md](../GATES.md). Comments don't count.
7. **What runs.** Each workflow is the same, line by line, as `WORKFLOWS` in `pipeline-rules.mjs` lists it. Only blank lines, comments, the words of a step's name and the commit of an action may differ. A step's name may not hold an expression, because GitHub would put its value in the public log. So nothing can hide that a command failed, such as `|| true`, no checkout can take another branch, no variable or token can move to another step, and no job, step or trigger can go missing, unless the list changes with it. A change that keeps this check from running gets past it (see below). The message names the line that belongs there and not the one that was found, because the log is public. The other rules say what may be on the list.
8. **Every check has a job.** Each check in `gates/checks.json` is in the layer that `LAYERS` in `pipeline-rules.mjs` lists for it, and none is missing. So none can move to a job that lacks its tools or its token. A test compares the layers with the required checks, and another compares those with what their jobs run, those of `sabotage` and `review record` included.
9. **CODEOWNERS.** It holds `* @ajsonamzi`, which gives the owner every file, and otherwise only blank lines, comments and two lines for each package or app that `FREE` in `pipeline-rules.mjs` lists, in that order. Those take out its `src/` and `test/` folders, and the list is empty at first ([ADR-0010](../adr/ADR-0010-product-code-without-approval.md)). GitHub uses the last line that matches a file, so any other line could take away more.

The check also fails if one of the listed workflows is missing.

## What this doesn't prove

- That this check runs. GitHub takes `checks.yml` from the pull request. One that changes the file so that neither the L0 job nor the sabotage job does its work passes, for example with a checkout of main in every job.
- What the register says about a check besides its layer. Sabotage cases break what the real checks look for, but of the stubs only `properties` has one (case 20). If another stub's `watch` names the wrong folder, it stays green when the code arrives. So a package may merge without the owner only once the gates that its code needs are real (ADR-0010).
- What the scripts behind the commands do. Those in `gates/scripts/` have tests or sabotage cases of their own, `run-checks.mjs`, which turns a failed check into a failed job, included. The two in `gates/tools/`, which fetch the tools and the packages, have neither.
- What a listed action does. A pinned action can itself use one that isn't pinned.

Only the code owner's review covers these.

## How it is tested

- `gates/scripts/pipeline-rules.test.mjs` holds workflows that must pass and workflows that must fail, each with its reason.
- Sabotage cases 09, 18, 35 to 37, 39 to 45 and 139 to 142 break a workflow, the register or CODEOWNERS and expect this check to fail. Case 143 breaks `run-checks.mjs`.
