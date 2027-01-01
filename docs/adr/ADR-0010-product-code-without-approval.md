# ADR-0010: Product code merges without the owner's approval

- Status: accepted when the pull request that adds it is approved, in force once the ruleset on main is changed to match
- Date: 1 January 2027
- Decider: Ayanda-Junior Sonamzi (repository owner)

## Context

[ADR-0008](ADR-0008-separation-of-duties.md) makes every pull request wait for the owner. Each change to product code has passed the full set of gates and a review by then, and work that builds on it stands still until the approval.

The gates are different. Claude Code writes the product code and the gates that judge it. If it could change both alone, nothing would stand between a mistake and main.

## Decision

A pull request of the project's GitHub App merges without the owner's approval if every file it changes is in the `src/` or `test/` folder of a listed package or app. The list is in [CODEOWNERS](../../.github/CODEOWNERS). Every required check must be green, the review record for its latest commit included ([SPEC-0002](../specs/SPEC-0002-pull-request-review.md)), so no important problem may be open.

The list starts empty, so at first nothing changes. A package joins it in a pull request that the owner approves, once the gates that its code needs are real for that package. Some gates are still stubs ([GATES.md](../GATES.md)), and a stub only notices the first code in the folders it watches. So for each package L4 must test properties of its own and L9 must measure it, or that pull request says why one doesn't apply. Code that handles personal data also needs a real check for it, and AI code needs L5 and L10. What a gate measures stays with the owner: the properties and limits of L4 and L9 go in a folder that isn't listed.

Everything else still needs the owner's approval, by name and for the exact commit, as ADR-0008 says:

- gates, workflows, settings, specs, decisions and every other document;
- the code of any other package or app, and every `package.json` and the lockfile, so every new dependency;
- a pull request that mixes the listed code with any of these;
- a pull request of anybody else, Dependabot included;
- a cost, a change to GitHub's settings, and the end of each phase, which aren't pull requests.

Two conditions come on top. The review must have read every changed file: a record with a `Not read` line goes to the owner. And the owner hears in the chat that the pull request will merge if its review passes, at least 30 minutes before it does. Minor problems may be open, as before, and the owner is told which. The pull request holds one commit, because a rebase merge puts every commit on main, also one that a later commit undoes.

The owner can hold any single pull request by saying so in the chat or on the pull request. Claude Code turns it into a draft at once, which GitHub refuses to merge, and only the owner's word makes it ready again. They can also end the whole arrangement at any time. Claude Code then sets the two settings of the ruleset back at once: one approval for every pull request, given after the latest push. GitHub then refuses a merge without one, whatever a later session knows. A pull request brings `rules-on-main.json`, CODEOWNERS and the documents in line. Until it is merged, the daily check of the rules on main fails.

## How it is enforced

- **CODEOWNERS** gives the owner every file and then takes out the folders of the listed packages. GitHub reads it from main, so a pull request can't free itself. `pipeline-policy` allows these lines only ([SPEC-0003](../specs/SPEC-0003-pipeline-policy.md)).
- **The review record check** fails until the owner has approved the commit, if the App didn't open the pull request, if it has more than one commit, or if the record has a `Not read` line. Once the owner has reviewed any pull request, with more than a comment, it also fails until their newest review is an approval that is newer than the record and names the commit ([SPEC-0002](../specs/SPEC-0002-pull-request-review.md)).
- **The ruleset on main** requires the code owner's approval, and no other. Until now it also asked for one approval on every pull request, given after the latest push. [GitHub's documentation](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) (read on 31 December 2026) says that a push which changes the files cancels an approval. A push that leaves every file the same doesn't. That's why the approval has to name its commit.
- **The code checks** allow nothing but TypeScript files in these folders ([SPEC-0005](../specs/SPEC-0005-code-checks.md)), and that code may import only listed modules of Node's, none of which starts another program ([SPEC-0006](../specs/SPEC-0006-imports-and-unit-tests.md)).

The same page doesn't say what happens to the code owner's approval when no other is required. So it was tried on 31 December 2026 and 1 January 2027, on a temporary branch with these two settings. GitHub refused to merge a change to a file of the owner ([#28](https://github.com/ajsonamzi/reconwright/pull/28)) and one that mixed it with product code ([#29](https://github.com/ajsonamzi/reconwright/pull/29)), and merged one with only product code ([#30](https://github.com/ajsonamzi/reconwright/pull/30)). It also refused a file moved from a gate's folder into product code ([#35](https://github.com/ajsonamzi/reconwright/pull/35)), and a change to a file of the owner that was pushed after the approval ([#34](https://github.com/ajsonamzi/reconwright/pull/34)). There, a new commit with the same files had kept the approval, and GitHub showed it on the new commit. The App opened all of these. One from the owner's own account wasn't tried, and Claude Code opens none from there.

## What this gives up

- Product code reaches main, and the public, before the owner has read it. Claude Code writes, reviews and merges it. Only the gates stand apart from that, and the owner approves those.
- The gates run product code, so they aren't fully apart from it. An app's code could still write to the files in which a gate keeps its results, and somebody who hides it on purpose could reach a module that the checks don't see. The review looks for that, and nobody looks after it.
- A mistake that no gate and no review finds is found later. Reverting the commit undoes it, but it stays in the history.
- The [OpenSSF Scorecard](https://github.com/ossf/scorecard/blob/main/docs/checks.md) looks at whether changes are approved, so its score can drop.
- As in ADR-0008, GitHub can't prove that a person gave an approval that Claude Code recorded.

## Alternatives considered

- **Approve everything, several at a time.** Safer, but work that builds on an unmerged change has to wait.
- **List the packages of Phase 1 now.** They don't exist yet. Once the stubs of L4 and L9 are real for the first one, nothing would notice another that has no properties or limits.
- **Approve nothing.** Then a gate could be loosened and the code it should stop merged, without anybody looking.
