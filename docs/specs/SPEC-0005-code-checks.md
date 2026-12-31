# SPEC-0005: the format, lint and types checks

- Status: accepted when the pull request that adds it is approved
- Checks: `format`, `lint` and `types` (L2), script `gates/scripts/check-code.mjs`, rules `gates/scripts/code-rules.mjs`

## Why

These checks are in place before the first package arrives, so no product code gets in without them. They cover the product code in `packages/` and `apps/`, and the tools' own settings at the top of the repository. The gate scripts in `gates/` use nothing but Node, have their own tests (the `gate-tests` and `gate-breaks` checks) and aren't covered here.

Three more checks use the same script and the same lists: `imports` and `unit-tests` ([SPEC-0006](SPEC-0006-imports-and-unit-tests.md)), and `mutation` ([SPEC-0007](SPEC-0007-mutation-testing.md)).

## Where code may stand

Product code is TypeScript. Under `packages/` and `apps/`, these files may exist, and any other fails, whatever its language:

- `<package>/src/`, `.ts` files: what the package does.
- `<package>/test/`, `.ts` files. Files named `*.test.ts` hold tests, and others help them.
- `<package>/package.json` and `<package>/README.md`.

The only dot in the name of a `.ts` file is the one before `ts`, or before `test.ts`. So a `.d.ts` file fails, because the compiler takes its word for what it says, and so does a `.spec.ts` file, because Vitest wouldn't run it.

Outside `packages/`, `apps/` and `gates/` the only code is the settings of the tools: `dependency-cruiser.config.js`, `eslint.config.js`, `stryker.config.js` and `vitest.config.ts`. Apart from those, only `.md`, `.yml` and `.yaml` files may stand there, and a few by name, such as `LICENSE` and `package.json`. Any other `.json` file fails, because ESLint can write one that makes it accept errors.

A new kind of file anywhere, such as test data, an image or Terraform, needs a change to these lists first.

## The checks

| Check | Tool | Fails on |
| --- | --- | --- |
| `format` | Prettier | code that isn't formatted the one agreed way |
| `lint` | ESLint with typescript-eslint, strict and with type information | any error or warning |
| `types` | TypeScript, `strict` | any type error, or a code file the compiler doesn't read |

- The gate works out which files to check. It names them to Prettier and ESLint, and compares them with the compiler's own report. Settings or an ignore file can't leave one out.
- Every check first compares the tools' settings files with the gate's own copies in `gates/settings/`, byte for byte. So a change to the settings is always a change to the gate as well, and the owner reviews it as one.
- While there is no package, they check the tools' own settings.
- The log leaves out any line of a tool's output that holds a possible ID or card number, because CI logs are public ([SPEC-0001](SPEC-0001-privacy-scan.md) says which).
- Without `node_modules` every check fails and says how to install.

## The tools

These are the first npm packages in this repository. `pnpm-lock.yaml` fixes every version, [SPEC-0004](SPEC-0004-dependency-checks.md) checks each one, and `gates/tools/install-packages.sh` installs them on GitHub with `pnpm install --frozen-lockfile`. That fails if the lockfile doesn't match the settings. pnpm itself is downloaded in a fixed version and checked against its SHA-256. Vitest, its coverage and dependency-cruiser are for the checks in SPEC-0006, and Stryker is for SPEC-0007.

- **Versions:** the newest release that is at least seven days old, so that a hijacked one has time to be caught. Two stay behind for now. Vite stays at 7, because Vite 8 needs packages under MPL-2.0, which isn't on the approved list ([ADR-0003](../adr/ADR-0003-visibility-and-ownership.md)). TypeScript stays at 6.0, because typescript-eslint 8 doesn't support a newer one. `@types/node` keeps to the major version of Node in `.node-version`, because it describes that Node.
- **An urgent security fix** may be newer than seven days. Then `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` names that package with its exact version, such as `vite@7.3.9`, and a comment gives the advisory. The owner approves each exception in its own pull request, and the entry goes once the release is seven days old. Without this, the vulnerability check and the age limit would together block every merge.
- **Install scripts:** none run, neither a downloaded package's nor one of this repository's own. esbuild asks to, and works without it.
- **Updates:** Dependabot proposes them weekly, and leaves out the versions of these three that aren't allowed. Those limits stand in `.github/dependabot.yml`, and no check compares them with this page or with `.node-version`. So a new major version of Node needs a new limit for `@types/node`, by hand.

## What this doesn't prove

- That the code works, or uses only what it may. SPEC-0006 is for that.
- That the tools' settings are strict enough. The gate notices a change, and the owner judges it.
- That a package is free of bad code. SPEC-0004 says what is checked.

## How it is tested

- `gates/scripts/code-rules.test.mjs` tests the rules, and `gates/scripts/check-code.test.mjs` runs the script with stand-ins for the tools.
- Sabotage cases 51 to 55, 60, 62, 66 and 77 run the real tools. `gates/sabotage/sample-package.mjs` adds a small package, and an app that uses it, that pass every code check. The suite first proves that they do, and then each case breaks one thing in them.
