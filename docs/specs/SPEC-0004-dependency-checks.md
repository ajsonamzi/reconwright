# SPEC-0004: the dependency checks

- Status: accepted when the pull request that adds it is approved
- Checks: `osv-scanner` and `licence-allowlist` (L6), script `gates/scripts/check-dependencies.mjs`, rules `gates/scripts/dependency-rules.mjs`

## Why

A package brings its bugs and its licence with it. [ADR-0003](../adr/ADR-0003-visibility-and-ownership.md) lists the allowed licences and rules out copyleft. These checks are in place before the first package arrives. They cover npm packages, the only kind this project's code will use.

## What they are for

They catch mistakes and ordinary changes: a package added without a look at its licence, a new vulnerability, a source other than the registry. The rules below are strict, so many disguises fail too, but the checks don't promise to catch someone who sets out to fool them. That is the owner's review: they approve every change to the lockfile, to a `package.json` and to pnpm's settings in this repository. `CODEOWNERS` gives the owner those files, and [SPEC-0003](SPEC-0003-pipeline-policy.md) keeps it that way.

## How it works

Both checks first read `pnpm-lock.yaml`, which names every package pnpm installs, direct or not. Then they run osv-scanner on it, pinned in `gates/tools/install-tools.sh`. It asks two free services from Google that need no key ([FREE-TIER.md](../FREE-TIER.md)): OSV for known vulnerabilities and deps.dev for licences. They receive package names and versions, which this repository publishes anyway.

## Rules for both checks

1. **Files for pnpm only where listed.** `pnpm-lock.yaml` and `pnpm-workspace.yaml` may stand at the top of the repository. Any other file whose name starts with `pnpm-` or `.pnpm` fails, and so does any `.npmrc`. Such a file could start a workspace of its own in a subfolder, run code that adds packages, or change the registry. A lockfile from npm, Yarn or Bun fails too.
2. **No package without a lockfile.** A `package.json` whose folder isn't a project in the lockfile may hold only keys that can't name a package. pnpm has many that can, `devEngines` among them, so the rules list the harmless ones. `packageManager` must be pnpm with an exact version. While there is no lockfile, this holds for every `package.json`, and `pnpm-workspace.yaml` may not exist. pnpm also reads `package.json5` and `package.yaml`; those always fail, and so does `package.json` spelt with capitals, which Windows and macOS open as the same file. With no lockfile and nothing that breaks this rule, the checks pass and say there is nothing to check.
3. **Registry packages only.** Every package in the lockfile has an exact version and nothing but a SHA-512 hash as its source. So a package from git, a web address or a folder fails: the services know packages by name and version, and can't say what such a copy holds. A package that carries others inside it (`bundledDependencies`) fails too.
4. **Only known lines.** Every line of the lockfile must have one of the forms listed in `dependency-rules.mjs`, in its own section. They are forms pnpm 12 writes in lockfile version 9.0, but not all of them. Anything else fails, so nothing is skipped because the check couldn't read it. In particular:
   - No section, project or package stands twice in one document.
   - A line stands at most one step deeper than the one before it, and only under a key without a value.
   - A value ends on its own line, because an open quote could swallow the lines after it. So could a `#` between brackets, which starts a comment and hides the closing bracket. It is refused there unless it is quoted.
   - pnpm copies a package's deprecation message into the lockfile. One that runs over several lines, or starts with an emoji or other unusual character, fails, although pnpm wrote it. The answer is another version or package, or a change to this rule.
   - Every project has its own `package.json` in this repository, so a folder outside it fails. A folder link (`link:`) leads to one of these projects.
   - Every package that `importers` or `snapshots` leads to also stands under `packages`, which is the part osv-scanner reads.
5. **No settings for the scanner.** An `osv-scanner.toml` can hide a vulnerability or a whole package, so the file may not exist.
6. **Everything was scanned.** The packages osv-scanner reports must be exactly the ones in the lockfile. If it can't finish, for example because a service is down, the check fails.

## Vulnerabilities

Any known vulnerability in any package fails, whatever its severity and also in a development tool. A new one can fail a pull request that didn't cause it. The answer is to update or remove the package.

## Licences

`gates/licences/allowed.json` holds the list from ADR-0003 and the exceptions, and a test compares them with the decisions. Every licence a package names must be on the list, or be an exception for that package. That includes a choice: `GPL-3.0-or-later OR MIT` fails, although MIT alone would be allowed, because ADR-0003 leaves anything else to the owner. An unknown licence fails.

## Exceptions

For licences there is one: `caniuse-lite` may have CC-BY-4.0 ([ADR-0009](../adr/ADR-0009-two-more-licences.md)). It holds for that package name only, in any version. Another one needs an ADR the owner approves. For vulnerabilities there is no way to make one yet.

## What this doesn't prove

- That a package's stated licence is right. deps.dev reads it from the package's own metadata.
- That a package is safe. Only published vulnerabilities are found.
- That a package says when it carries others inside it. The check relies on the lockfile pnpm wrote.
- That the lockfile matches `pnpm-workspace.yaml` and the `package.json` of each project in it. The job that installs packages must use `pnpm install --frozen-lockfile`, which fails if they differ.
- That pnpm itself is safe, until there is a lockfile that lists it.
- What code holds that someone copied into the repository, because no lockfile names it.
- What a script or a workflow downloads by itself, for example with `npx`.
- Which registry pnpm downloads from. `pnpm-workspace.yaml` can set it, and the owner reviews that file.

## How it is tested

- `gates/scripts/dependency-rules.test.mjs` tests each rule on small examples.
- `gates/scripts/check-dependencies.test.mjs` runs the whole check with a stand-in for osv-scanner, also one that fails.
- Sabotage cases 17 and 47 to 50 add a GPL package, a vulnerable package, a settings file that hides it, a package with no lockfile, and a package that has the licence of an exception made for another. Cases 17, 47 and 50 ask the real services.
