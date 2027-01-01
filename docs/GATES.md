# Gates

Every pull request to main must pass every check below, except the ones marked as daily or nightly, and main takes no direct pushes. **A check counts only once it has been seen to fail:** the sabotage suite (`gates/sabotage/`) breaks the repo on purpose, one case at a time, and each case must be caught by the check it names. A real check with no case fails the suite.

A layer with nothing to check yet runs as a **stub**. A stub passes only while nothing it watches exists, so code can't arrive before its gate does (sabotage case 20).

The checks are registered in `gates/checks.json`. Run them locally with `node gates/scripts/run-checks.mjs` (add `--layer L1` for one layer) and the sabotage suite with `node gates/scripts/run-sabotage.mjs`. The CI tools (actionlint, gitleaks, osv-scanner, zizmor) are pinned and checksum verified in `gates/tools/install-tools.sh`. The code checks need the npm packages: run `pnpm install --frozen-lockfile` first.

## Status (Phase 1, in progress)

| Layer | Required check | Check | Status | Sabotage cases | Counts? |
| --- | --- | --- | --- | --- | --- |
| L0 Pipeline | L0 pipeline | pipeline-policy ([SPEC-0003](specs/SPEC-0003-pipeline-policy.md)): workflows in plain YAML that hold only listed keys, triggers and actions, actions pinned to full SHAs, read-only default token, standard runners only, no second job named like a required check, every workflow the same as its list line by line, every check has a job, CODEOWNERS gives the owner every file but the code and tests of the listed packages (ADR-0010) | Real | 09, 18, 35 to 37, 39 to 45, 139 to 142 | Yes |
| | | actionlint | Real | 21 | Yes |
| | | zizmor | Real | 22 | Yes |
| L1 Secrets and privacy | L1 secrets and privacy | gitleaks (working tree in the suite; full history in CI) | Real | 23 | Yes |
| | | em-dash: files, commit messages, PR title and body | Real | 08 | Yes |
| | | privacy-scan: unlisted checksum-valid ID or card numbers in files, paths, every commit, PR title and body; commit times in UTC ([SPEC-0001](specs/SPEC-0001-privacy-scan.md)) | Real | 07a, 07b, 07c | Yes |
| | | GitHub push protection | Repo setting | (GitHub's own) | n/a |
| L2 Code | L2 code | inline-disables | Real | 19, 61, 69 | Yes |
| | | format: Prettier ([SPEC-0005](specs/SPEC-0005-code-checks.md), as for the next two; all the code checks refuse settings that differ from `gates/settings/`) | Real | 51, 52 | Yes |
| | | lint: ESLint, strict and with type information, no warnings; product code in the right place | Real | 53, 60, 66, 73, 77, 80 to 115, 119, 121 to 130, 146 to 154 | Yes |
| | | types: TypeScript, strict, every code file read | Real | 54, 55, 62 | Yes |
| | | imports: dependency-cruiser, which code may use which, and only declared packages ([SPEC-0006](specs/SPEC-0006-imports-and-unit-tests.md), as for the next one) | Real | 56, 65, 67, 68, 70, 71, 74, 78, 120, 144, 145 | Yes |
| | | unit-tests: Vitest on Node's own loader, every test run and passed the first time, 90% of lines, branches and functions covered in every file | Real | 57 to 59, 63, 64, 72, 75, 76, 79, 118 | Yes |
| L3 Tests of tests | L3 tests of tests | gate-tests: the gates' own rules have tests, all passing, none missing, empty, skipped or excused, and the expected number run | Real | 24 to 34, 38, 46, 137, 138, 143 | Yes |
| | | gate-breaks: every test of the gates fails for at least one deliberate break, and by an assertion ([SPEC-0008](specs/SPEC-0008-gate-breaks.md)) | Real | 131 to 136 | Yes |
| | | mutation: Stryker changes the code on purpose; every single test fails for at least one change, and the tests notice 80% of them in every package and app ([SPEC-0007](specs/SPEC-0007-mutation-testing.md)) | Real | 116, 117 | Yes |
| | review record | review-record: the App's record of a finished review of the latest commit: every area covered, any unread file named, nothing important open, and the owner's approval where the spec asks for it ([SPEC-0002](specs/SPEC-0002-pull-request-review.md)) | Real | 32, 33, 34 | Yes |
| | (daily) | repository: the rules on main are the ones listed in `gates/settings/rules-on-main.json`, and the last review of the whole repository is recent and left nothing important open ([SPEC-0009](specs/SPEC-0009-repository-review.md)) | Real | 137, 138 | Yes |
| | sabotage | the sabotage suite | Real | 38, and its own tests: every kind of bad case fails it, and so does an uncovered check | Yes |
| L4 Properties | L4 properties | properties: money conserved, no double allocation, idempotency, order independence, parser fuzzing | Stub (Phase 1) | 20 (stub guard); 01, 03 (Phase 1) | No |
| L5 AI evals | L5 AI evals | ai-evals: zero false auto-posts, every injection to the human queue, zero personal data canaries | Stub (Phase 2) | 05, 06 (Phase 2) | No |
| L6 Supply chain and ownership | L6 supply chain and ownership | ownership | Real | 16a, 16b, 16c | Yes |
| | | licence-allowlist: every npm package has a licence on the approved list, or its own exception ([SPEC-0004](specs/SPEC-0004-dependency-checks.md)) | Real | 17, 49, 50 | Yes |
| | | osv-scanner: no npm package has a known vulnerability ([SPEC-0004](specs/SPEC-0004-dependency-checks.md)) | Real | 47, 48 | Yes |
| | | sbom-and-signing: Syft SBOM, cosign keyless, build attestations | Stub (Phase 3) | Phase 3 | No |
| | CodeQL (actions), CodeQL (javascript-typescript) | CodeQL, security-extended queries | Real | Phase 1 | No |
| | (nightly) | OpenSSF Scorecard, target 8 or more | Real | n/a: a score, not a gate | n/a |
| L7 Infrastructure | L7 infrastructure | terraform fmt and validate, TFLint, Trivy config, OPA on the plan | Stub (Phase 4) | 10 (Phase 4) | No |
| L8 Containers and Kubernetes | L8 containers and Kubernetes | Hadolint, Trivy image, kubeconform, the kind and KEDA scale test | Stub (Phase 3) | 11 (Phase 3) | No |
| L9 Performance | L9 performance | benchmark throughput floor, fail on a regression over 10% | Stub (Phase 1) | 14 (Phase 1) | No |
| L10 Resilience | L10 resilience | model faults, resume after a kill, dead-letter list | Stub (Phase 2) | 15 (Phase 2) | No |

The suite runs its cases side by side, four at a time on GitHub and one at a time on a PC with little memory (`--at-once` changes that), each in its own copy of the repository. It breaks files only. How the em-dash and privacy-scan checks read pull request text and commits is covered by `gates/scripts/check-text.test.mjs`, which gate-tests runs.

**No local actions for now.** GitHub now recommends the self-repository form (`uses: $/.github/actions/...`) for actions in the same repository, and zizmor flags the older `./` form. actionlint 1.7.12, the latest release on 10 December 2026, rejects `$/` as an invalid action reference. Switching either rule off would weaken a gate, so the workflows repeat their two setup steps instead of sharing a local action. Revisit when actionlint supports `$/`.

Sabotage cases 01 to 18 are the minimum set from the build plan, numbered as there; 07 and 16 are split into 07a to 07c and 16a to 16c. Cases 19 onwards are extra. Cases 51 to 130 and 144 to 154 start from a small package and app that pass, so the suite also shows that the code checks accept good code. Cases 02, 04, 12 and 13 arrive with their checks in Phase 1.

## Between pull requests

Main can go wrong without a change, so it is looked after as well ([SPEC-0009](specs/SPEC-0009-repository-review.md)). Every day, `checks.yml` runs in full on main, and `repository.yml` compares the rules on main with the ones in `gates/settings/rules-on-main.json`. A review of the whole repository by Claude Code is due every seven days. Nothing starts it by itself yet, but the daily check fails when it is more than a day late.

## Required status checks on main

The ruleset on main requires these checks by name:

- L0 pipeline
- L1 secrets and privacy
- L2 code
- L3 tests of tests
- L4 properties
- L5 AI evals
- L6 supply chain and ownership
- L7 infrastructure
- L8 containers and Kubernetes
- L9 performance
- L10 resilience
- sabotage
- review record (since 18 December 2026)
- CodeQL (actions)
- CodeQL (javascript-typescript)

## Repository settings

Approved by the owner. A daily check compares the rules in force on main with `gates/settings/rules-on-main.json`. The weekly review compares the rest with this section, and also who may bypass the rules ([SPEC-0009](specs/SPEC-0009-repository-review.md)). Neither changes anything.

- Ruleset on main: block deletion and force pushes; require a pull request; require the status checks above to pass, up to date with main; require conversation resolution. Merges are rebase only, so commits keep their author. Nobody can bypass it.
- Approval, once the ruleset is changed as ADR-0010 says: the code owner's account approves every pull request that changes a file of the owner, which is every file but the code and tests of the packages listed in CODEOWNERS ([ADR-0010](adr/ADR-0010-product-code-without-approval.md)). The code owner's review is required, no other approval is, none is asked specially after the latest push, and a push that changes the files is to cancel one. From 18 December 2026 until that change, every pull request needs one approval, given after the latest push. The owner gives it in chat and Claude Code records it, so the rule can't prove on its own that a person approved. From 03:07 until 09:00 UTC on 31 December 2026 the owner let Claude Code approve its own finished work after one more review of its own, and [#19](https://github.com/ajsonamzi/reconwright/pull/19) was merged that way ([ADR-0008](adr/ADR-0008-separation-of-duties.md)). The project's GitHub App, reconwright-builder, opens the pull requests (docs/adr/ADR-0008). The App is installed on this repository only.
- CodeQL results, on since 18 December 2026: the ruleset blocks a merge while CodeQL reports a security alert rated high or critical, or any other alert rated error. The two CodeQL status checks only prove that the scan ran; this rule acts on what it found.
- Actions: standard runners only; default workflow token read-only; Actions may not create or approve pull requests; workflow runs from all outside contributors need approval; actions must be pinned to a full commit SHA.
- Security: secret scanning and push protection on; Dependabot alerts and security updates on; private vulnerability reporting on.
- Secrets live only in environments; forks get none.
- Environments (from Phase 4): tier1-edge, deployable from main only, with the owner as required reviewer.
