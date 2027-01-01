# SPEC-0006: the import and unit test checks

- Status: accepted when the pull request that adds it is approved
- Checks: `imports` and `unit-tests` (L2), script `gates/scripts/check-code.mjs`, rules `gates/scripts/code-rules.mjs`

## Why

[SPEC-0005](SPEC-0005-code-checks.md) checks how code is written and where it stands. These two check what it uses, and that it works. They are in place before the first package arrives. While there is no package, they pass and say that there is nothing to check yet.

## The checks

| Check | Tool | Fails on |
| --- | --- | --- |
| `imports` | dependency-cruiser | a cycle, a package that uses an app, an app that uses another app, a way into another package other than its `src/index.ts`, a use of a test file, or any import that isn't on the list below or can't be found |
| `unit-tests` | Vitest | a test or suite that fails, is skipped, is expected to fail, may be tried again, has the same name as another in its file or ends without an assertion, a test file where nothing ran, or a source file with less than 90% of its lines, branches or functions covered |

- As in SPEC-0005, the gate compares each tool's own report with its list of files, and the settings with its copies in `gates/settings/`.
- Each source file counts by itself for the 90%, and one that no test loads has nothing covered. A comment that takes code out of the count fails the `inline-disables` check.
- Node loads the code for the tests, not Vite. Vite would first rewrite it, and so accept code that Node can't run, such as a decorator. The setting for this is marked as experimental, so an update of Vitest needs a look at it. Sabotage case 76 fails if it stops working.
- ESLint has a list of what a test may use, below. It refuses the rest, because there is always one more way to write a test that proves nothing.
- The coverage report finds nothing to count in a default export, so ESLint refuses one in product code.
- The tests never write a snapshot (a stored expected result). A missing one fails, or the code's own answer would become the expected one.

## What code may import

- Files of its own package, by a path that stays inside it and is written as Node needs it: `./cents.ts`, not `./cents.js`.
- These modules of Node's: `assert`, `buffer`, `crypto`, `events`, `path`, `perf_hooks`, `readline`, `stream`, `timers`, `url` and `util`. Also `fs`, in the `src/` of an app only, so a package and a test get the content of a file as an argument. Among the others are some that start a program or load code that no check sees, and a test that writes files could change those in which a gate keeps its results. `import type` may name any module, because Node removes it. A new one needs a change to the list in `code-rules.mjs`.
- Another package, by name, if its own `package.json` declares it, not as an `npm:` alias, and the name doesn't lead to a folder outside `packages/` and `apps/`. Product code needs it under `dependencies`. A test may also use its `devDependencies`, but not the repository's other tools. Types that are published by themselves are declared as `@types/foo`, and `import type` may then name `foo`. `import { type Foo }` is refused, because Node would still load the package.
- Node's `assert`, in `src/` only. A test checks with `expect()`, because the rules below go by that name. No check knows every other library that could do the same, so the review refuses one in `devDependencies`.
- Vitest, in `*.test.ts` files only, because a test in any other file might never run. A test may use `test`, `describe`, `expect` and the four functions that run before or after tests. It uses them by those names, because the rules for tests go by name, and no other variable, function, class or import in a test may have those names. A property may. It may not use `vi`, which can load or replace code by a path that no check sees, so code gets its clock and its other parts as arguments.

ESLint enforces what a test may take from Vitest, and refuses `import()`, because its name can be worked out while the code runs. In product code and its tests it also refuses `eval`, `Function`, `require`, `module`, `globalThis` and `global`, the names `constructor` (except for a class's own) and `setEngine`, also as a whole text, which loads a library into `node:crypto`, and of `process` it allows only `argv`, `exitCode`, `stderr`, `stdin` and `stdout`. The rest of `process` can load a module without an import, start another program, or tell the code that a test is running.

In every package, `exports` in `package.json` is `"./src/index.ts"` and nothing else, so its users get the code that was checked.

## What a test may use

- `test` and `describe`, also with `.each` and a list written in place, because no test exists for an empty list. Only with one text as its name and a function written in place. Nothing else that hangs on them, such as `test.concurrent`, where tests share one count of assertions.
- A test, a suite and the functions that run before or after tests stand at the top of the file or directly in `describe`, never in an `if`, a loop or another function. Vitest can silently leave out one that stands elsewhere. For the same reason, only plain statements and declarations stand directly in `describe`: an early `return` would leave out what follows.
- `expect()` with a matcher that is called, such as `expect(x).toBe(1)`, as a statement of its own. Without a matcher, or with `toString()`, it counts as an assertion but checks nothing. With `.catch()` behind it, its failure could get lost. `expect(f).not.toThrow()` is refused, because it doesn't wait for an async `f` that fails later.
- `expect()` of a promise needs `resolves` or `rejects`. Without them, `expect(read()).not.toBe(5)` compares the promise, not its value, and always passes. The same goes for a promise in a list or an object, and for one given to the matcher. An object that holds a promise is refused with any matcher, so check its other parts one by one.
- A test sets only variables of its own, so that no other test needs it to run first. `beforeEach` can set one for all of them.
- `expect()` stands directly in the test, not in another function, such as a callback or `beforeEach`, and not in a `try` that has a `catch`. Vitest counts an assertion for whichever test is running, and a `catch` can hide that it failed. No `expect()` stands under an `if` or a `switch`, and a test has no `break`, no `continue` and no `return` before its end, because each could leave out an assertion. None stands in a loop either, because the loop could run zero times: use `test.each`, or compare the whole list. A shared function can return a value for the test to check, and `expect(() => ...).toThrow()` checks an error.

## What this doesn't prove

- That the tests are good. Coverage says a line ran, not that a test would notice a mistake in it. Mutation testing ([SPEC-0007](SPEC-0007-mutation-testing.md)) is for that.
- That every assertion says something. SPEC-0007 shows that each test can fail, not each `expect()` in it. ESLint sees a promise only if the type says so. It misses one of the type `unknown` or `any`, more than three levels deep in lists and objects, or inside the promise that `resolves` waits for. It also misses a value whose `then` may be a text as well as a function, and some promises held by a class or interface that extends a collection, such as `Map` or `Set`.
- That code is loaded by an import at all. The rules above refuse the plain ways, and somebody who sets out to hide one will find another. What a declared package does isn't checked either. The review looks for that.
- That an app writes only where it should. Its tests run its code, and can get `fs` from it. The review looks for that too.
- That code does the same in real use as in a test. It can't read `process.env`, but it could look at its arguments, or at what Vitest leaves in the program. The review looks for that as well.

## How it is tested

- `gates/scripts/code-rules.test.mjs` tests the rules, and `gates/scripts/check-code.test.mjs` runs the script with stand-ins for the tools.
- Sabotage cases 56 to 59, 63 to 65, 67, 68, 70 to 76, 78 to 115, 118 to 130 and 144 to 154 run the real tools, starting from the sample package of SPEC-0005.
