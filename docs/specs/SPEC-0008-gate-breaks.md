# SPEC-0008: every gate test is seen to fail

- Status: accepted when the pull request that adds it is approved
- Check: `gate-breaks` (L3), script `gates/scripts/check-gate-breaks.mjs`, rules `gates/scripts/break-rules.mjs`

## Why

The mutation check ([SPEC-0007](SPEC-0007-mutation-testing.md)) shows that every test of the product code can fail. The gate scripts have tests too, and those deserve the same doubt: a gate test that can't fail protects nothing.

Those tests run with Node's own test runner, and Stryker can't tell which of them failed there. So the changes to the code are written down by hand.

## The check

Each test file in `gates/scripts/` has a list in `gates/breaks/` with the same name. A line in it is one break:

- `file`: the file to change, anywhere in `gates/`, but not a test.
- `find` and `put`: the text to replace, which must stand there exactly once, and what to put in its place.
- `fails`: the tests that must fail then.

The check first runs every test without a break. Then it makes each break in a copy of the repository, by itself, and runs only the tests it names. It fails on:

- **a test that no break names.** So a new gate test needs a break, or the pull request can't merge.
- **a named test that doesn't fail.** It counts only if one of its assertions failed. If the break makes the code throw an error, that says nothing about what the test asserts.
- **a break that makes a script crash.** Many tests start a script as a program of its own and look at its exit code. Any crash changes that. So every Node program that a test starts leaves a note, and takes it back when it ends in order. A note that stays behind is of a program that crashed or was stopped.
- a break that no longer fits the code, changes nothing or names no test.
- a test file without a list, a list without a test file, and two tests of one name in a file.
- a test that fails, or a program that crashes, without any break.

So no error may go uncaught in a script that a test starts. If it can't do its work, such as when git fails, it says why and exits.

A break may make code slow, for the tests that limit how long it takes. After three minutes the run is stopped, with the programs it started, and the check fails. On Linux and macOS, one that has left its group lives on.

The copy of the repository has its own git repository, but no npm packages: the gates use nothing but Node.

## What this doesn't prove

- That every assertion in a test can fail. The check sees tests, as the mutation check does.
- That a test notices every mistake. Someone picked the breaks, and there is no score. The review of a new gate still breaks it in other ways.
- That a break which ends a script with `process.exit()` shows anything about an assertion. For the check, that is an end in order.
- That a break which makes a script throw an error shows anything, if the script catches that error itself. `git()` in `lib.mjs` does, and so does the sabotage suite. For the check, the script then only gave a wrong answer.
- Anything about a program that a test starts without the environment it was given. Such a program leaves no note. `registry.test.mjs` and `end-recorder.test.mjs` do that on purpose, because they stop programs or make them crash.
- That a test of a time limit fails for its time in every case. "a long row of zeros is scanned quickly" fails for a wrong answer.
- Anything about the scripts without tests of their own, such as `check-pipeline.mjs` and this check's own script. The sabotage suite covers those.

## How it is tested

`gates/scripts/break-rules.test.mjs` tests the rules, `gates/scripts/registry.test.mjs` the time limit, and `gates/scripts/end-recorder.test.mjs` and `gates/scripts/gate-test-reporter.test.mjs` the notes that the check goes by. All four have breaks of their own. Sabotage cases 131 to 136 run the whole check, but on two of the test files, because all of them take minutes: a test that no break names, a break that nothing notices, a break that only throws an error inside a rule, a missing list, a test that fails by itself, and a break that only makes a script crash.
