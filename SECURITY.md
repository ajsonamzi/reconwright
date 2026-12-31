# Security policy

reconwright is demonstration software that runs on synthetic data only. There are no releases yet, so only the newest commit on `main` counts.

## Report a vulnerability

Please use GitHub's [private report form](https://github.com/ajsonamzi/reconwright/security/advisories/new), not a public issue. On GitHub, only you and the owner can read the report until the fix is on `main`. Then it is published as an advisory. The owner works on it with Claude Code, as on everything here. Say:

- which file or workflow it is about, and at which commit;
- what someone could do with it;
- the steps that show it, with made-up data only.

Please allow 90 days for a fix before you disclose the vulnerability anywhere else. The fix itself is a public pull request, like every change here. It won't describe the flaw ([SPEC-0009](docs/specs/SPEC-0009-repository-review.md)), but the change can give it away before it is on `main`.

The owner closes a report that isn't about a vulnerability, and says why.

## Vulnerabilities in dependencies

The checks run on every pull request, on every push to `main` and once a day, and they fail while a package in the lockfile has a known vulnerability ([SPEC-0004](docs/specs/SPEC-0004-dependency-checks.md)). [#17](https://github.com/ajsonamzi/reconwright/pull/17) shows how one is handled: the advisories, what was looked at before the update, and an exception to the seven days that a new release has to wait here ([SPEC-0005](docs/specs/SPEC-0005-code-checks.md)).
