# ADR-0007: Use the latest Node.js LTS

- Status: accepted
- Date: 18 December 2026
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

The build plan named Node.js 24 LTS. On 20 October 2026 Node 24 moved to maintenance, and on 28 October 2026 Node 26 became the active LTS ([release schedule](https://github.com/nodejs/Release)). On 18 December 2026 the newest stable release, 26.15.1, was also the newest LTS.

## Decision

Always use the latest. This replaces Node 24 in the build plan.

- **Node.js:** `.node-version` holds the newest LTS major, now 26, and CI installs its newest patch. A new LTS major arrives by pull request, like any other change.
- **npm packages:** the newest release that is at least seven days old and that the approved licences, the other tools and the version of Node here allow ([SPEC-0005](../specs/SPEC-0005-code-checks.md) names the exceptions).
- **GitHub Actions and CI tools:** the newest release, pinned to a commit SHA or checksum. Dependabot proposes action updates weekly, seven days after release, so that a hijacked release has time to be caught.
