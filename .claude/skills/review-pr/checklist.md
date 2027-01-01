# Review checklist

One section for each area the review record reports on. Write down what you checked, not only what you found.

## Spec

- The change does what its spec or ADR says. Quote the line that each gap breaks. If there is no spec, say so; don't invent requirements.
- The spec came first, and says what the code can't do.
- The change holds only what it says it does. Anything else belongs in its own pull request.
- Nothing was decided that the owner should have been asked about.

## Correctness

- Empty, missing, repeated, very large, very small and out-of-order input; limits and the values either side; dates, time zones and rounding. Money is whole cents, never a decimal fraction.
- Follow each changed value outwards: who calls it, who reads it, where else the same value or rule is written down, and which tests fix it in place.
- For anything renamed or deleted, find every reference left behind in code, docs, workflows and tests.
- If the change explains a failure, the cause is shown by a log, a test or a document. Otherwise call it a guess.
- A fix removes the cause everywhere, not one symptom.

## Security and privacy

- No secret, personal data or private project detail in files, paths, logs, errors, test data, commit messages or pull request text. Everything here is public. That goes for where the owner is, too, so times are in UTC, those of new commits included. The privacy scan checks commits only on a pull request, so look at theirs before the first push.
- Input from outside is checked before it is used: file contents, file names, references, model answers, web requests.
- No control was removed or loosened: a check, a permission, a limit, masking, logging, the human queue.
- Workflows: no pull request text inside a script, the smallest permissions per job, no `pull_request_target`, actions pinned to a full SHA, secrets only in environments, and cloud login limited to this repository and branch.
- Nothing is open to the public by default, and no permission is wider than its use.
- Personal data is masked before any text reaches a model.

## Design

- The rules in the build's design hold: the model suggests and never decides, a repeated run changes nothing, the audit trail only grows, a failing model sends everything to the human queue, and every run is metered.
- Each part has one job, and code sits in the right package. Shared rules are written once.
- A new setting is validated, used and documented. A setting that does nothing is a problem.
- Names, layout and style match the files beside it. Generated files aren't edited by hand.
- Failures are loud and say what to do. Retries are limited and safe to repeat. Long lists are read to the end.
- Comments say why, not what.

## Tests and gates

- Every new check has a sabotage case. Break the code in at least two ways, one at a time: how it is wired (a condition turned round, a step left out) and what it holds (a wrong constant, a right-looking wrong answer). Report how many breaks the tests caught, and keep the useful ones of a gate in `gates/breaks/`.
- Product code does the same in real use as in a test: it doesn't ask its environment whether it is tested. It loads nothing that the imports check can't see, such as by running a text as code, by starting a process or through a declared package that does so. An app writes only to the files that it was told to, never to the repository, `node_modules` or a gate's reports.
- No check can pass because it found nothing to check: no files, no tests, an empty list, a format it couldn't read.
- A test doesn't compare a value with itself, or with a constant it imports from the code under test.
- A test fails because of what its `expect()` says, not only because the code or a hook such as `beforeEach` or `afterEach` throws an error. The mutation check can't tell the two apart.
- Each test works without the ones before it: it changes no list, object, file or other state that a later one needs.
- Tests check with Vitest's `expect()` only. No package adds another assertion library.
- Stand-ins for other systems also return broken and empty answers, and the test checks what was sent to them.
- Proof that something works comes with proof that it fails when it should.
- Tests that read files work with both kinds of line ending.
- No gate got weaker: no skipped test, lowered number, wider exception or inline suppression.

## Claims

- Check every promise in the docs, comments, error messages, test names, commit messages and pull request text against the code. Then search for the same promise elsewhere: all copies change together.
- Every number was measured, and the command that gives it is known. Estimates are labelled.
- Facts about GitHub, Cloudflare or any other provider come from its own current documentation, with the address and date.
- docs/GATES.md, the README and the specs match what is there now.
- Say how sure you are: you ran it and saw it fail when it should, you read it, or you remember it. The last one isn't enough for a claim in this repository.

## Operations

- Say what merging sets off: workflows on main, published pages, deploys. Name every job that is skipped on a pull request, because its first real run is after the merge.
- Say how to undo it, and what can't be undone.
- If it depends on another pull request, a setting or the owner doing something, name that and leave the point open until it is done.
- Scheduled jobs and alarms tell someone when they fail. If the change adds or alters a schedule, list this as open: after the merge, somebody has to look at whose name its first planned run carries (docs/specs/SPEC-0009-repository-review.md). New logs have a time limit.
- Infrastructure, once it exists: nothing that holds data is destroyed or replaced by surprise, renames carry the old state with them, versions are pinned, no account number or address is typed in, every new call has its permission, and things are created in an order that works. Quote the plan's counts.
- Containers, once they exist: limits are set, nothing runs as an administrator, and work that is interrupted resumes without doing anything twice.

## Cost and licences

- Nothing can cost money, now, after a free period, or at a limit. Standard runners only.
- Every new dependency is needed, maintained, and under a licence ADR-0003 allows. Nothing was copied from elsewhere.
- No payment, pricing or sponsorship content, and no open-source licence text.
