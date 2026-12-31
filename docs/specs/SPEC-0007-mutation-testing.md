# SPEC-0007: mutation testing

- Status: accepted when the pull request that adds it is approved
- Check: `mutation` (L3), script `gates/scripts/check-code.mjs`, rules `gates/scripts/code-rules.mjs`

## Why

A check counts in this repository only once it has been seen to fail. The same goes for a test. Coverage says that a test ran a line, not that it would notice a mistake there.

Mutation testing makes many small changes to the code on purpose, such as `>` into `>=`, and runs the tests for each one. If they still pass, nobody would notice that mistake.

## The check

Stryker makes the changes and runs the tests with Vitest. The gate reads its report, and fails on:

- **a test that fails for none of the changes.** It may prove nothing, so the check names it. This holds for every single test, and every row of a `test.each` is one.
- **a package or app where the tests notice less than 80% of the changes.** Each counts by itself, so a well tested one can't make up for another.
- a test file that Stryker didn't run.

How it works:

- The gate names the files to change: every `.ts` file in a `src/` folder. The log lists those in which Stryker found nothing to change, such as one that only passes on what other files export.
- For each change, all the tests that run the changed code run to the end. Stryker would normally stop at the first that fails, and then the others would seem never to fail.
- Only a change that made a test fail, made the code run without end or stopped it from loading counts as noticed. Anything else counts as missed, also a change that Stryker was told to leave out, or one where Stryker or Vitest itself crashed.
- An endless loop or an error while loading stops the whole run, so it doesn't count as a failure of any one test. A test needs another change that it fails for. The time limit is 20 seconds more than Stryker expects, so that a slow machine doesn't look like an endless loop.
- Stryker finds a test again by its name. So the name, and what `test.each` puts into it, may not be worked out by the code under test: a change to the code would change the name too. The check then fails and shows the new name.
- Stryker takes two tests of one name in a file for one test, and leaves out spaces at the ends of a name. So the `unit-tests` check refuses a second test of the same name ([SPEC-0006](SPEC-0006-imports-and-unit-tests.md)).
- Stryker works in a copy of the repository, in `.stryker-tmp/`, which it deletes afterwards. It doesn't change the real files.
- Its settings, `stryker.config.js`, have a copy in `gates/settings/`, as in [SPEC-0005](SPEC-0005-code-checks.md). A comment that switches it off fails the `inline-disables` check.
- While there is no package, the check passes and says that there is nothing to check yet.

## The tool

Stryker 10.2.0 (Apache-2.0) and its Vitest runner. One of its packages, `caniuse-lite`, has its own licence exception ([ADR-0009](../adr/ADR-0009-two-more-licences.md)). It asks for versions of `minimatch` and `qs` with known vulnerabilities, so `pnpm-workspace.yaml` replaces them with fixed ones. For `minimatch` that is a new major version, and the sabotage cases show that Stryker works with it.

## What this doesn't prove

- That every `expect()` in a test can fail. The check sees tests, not the assertions in them. ESLint refuses many ways for one to check nothing, and SPEC-0006 names some that it misses.
- That a test fails for the right reason. If a change makes the code throw an error, the test fails, even if its `expect()` says nothing useful. The same goes for an error in a function that runs before or after tests: each test it belongs to then counts as failed, and an error in `afterAll` looks like code that didn't load. The review looks at what each test says.
- That every test works by itself. For most changes, Stryker runs only some of the tests. One that needs an earlier test would then fail for want of it, and seem to notice every change. ESLint refuses a test that sets a variable from outside it, but not one that changes what a shared list or object holds, or calls a function that does. The review looks for that.
- That code of one package is tested by another. In the copy, an app still uses the unchanged package, so a package needs tests of its own.
- That the code does the right thing. If the code and its test hold the same mistake, both pass.
- That a mistake outside the known kinds of change would be noticed. Stryker doesn't change a number, for example. So a test that only repeats a number from the code never fails, and the check refuses it. It follows that a package can't hold numbers and nothing else: they belong with the code that uses them.

Some changes make no difference to what the code does, so no test could notice them. That is one reason why the limit isn't 100%.

## How it is tested

- `gates/scripts/code-rules.test.mjs` tests the rules, and `gates/scripts/check-code.test.mjs` runs the script with a stand-in for Stryker.
- Sabotage cases 116 and 117 run Stryker itself: a test that never fails, and tests that notice too few changes. The suite first proves that the sample package passes.

The tests of the gate scripts run with Node's own test runner, which this check doesn't cover. [SPEC-0008](SPEC-0008-gate-breaks.md) has the same rule for them.
