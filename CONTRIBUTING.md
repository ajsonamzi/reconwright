# Contributing

The code is public to read, but all rights are reserved ([LICENSE](LICENSE)), and this repository does not accept outside contributions. Only pull requests from the owner, the project's own GitHub App and Dependabot are merged ([ADR-0003](docs/adr/ADR-0003-visibility-and-ownership.md)).

- **Found a mistake?** Please [open an issue](https://github.com/ajsonamzi/reconwright/issues/new/choose).
- **Found a vulnerability?** Please report it in private, as [SECURITY.md](SECURITY.md) says.

## How a change gets to main

```mermaid
flowchart LR
    spec[Spec or decision] --> change[Pull request]
    change --> checks{Do the automatic checks pass?}
    checks -- no --> change
    checks -- yes --> review{Does the review find nothing important?}
    review -- no --> change
    review -- yes --> product{May it merge without the owner?}
    product -- yes --> main[(main)]
    product -- no --> approval[The owner approves that commit]
    approval --> main
```

1. A spec ([docs/specs](docs/specs)) or a decision ([docs/adr](docs/adr)) leads the code.
2. The project's GitHub App opens the pull request, one for each step. Dependabot opens its own for new versions, and the same steps apply. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).
3. Every required check in [GATES.md](docs/GATES.md) must pass, the record of the review aside, which comes next. A new check needs a sabotage case that shows it can fail.
4. Claude Code reviews the change and fixes every important problem that it finds. It posts a record on the pull request, which also names any minor problem left open ([SPEC-0002](docs/specs/SPEC-0002-pull-request-review.md)). A good record for the newest commit is the last required check.
5. A pull request of the project's App that changes only the code and tests of a listed package is then merged, under the conditions of its decision ([ADR-0010](docs/adr/ADR-0010-product-code-without-approval.md)). For any other, the owner approves exactly that commit in a chat with Claude Code, which records the approval on GitHub from the owner's account ([ADR-0008](docs/adr/ADR-0008-separation-of-duties.md)). Any later push needs a new review and a new approval. ADR-0008 describes the one exception, [#19](https://github.com/ajsonamzi/reconwright/pull/19).
