// Tests of the code checks' rules (docs/specs/SPEC-0005-code-checks.md, SPEC-0006-imports-and-unit-tests.md
// and SPEC-0007-mutation-testing.md).
import assert from "node:assert/strict";
import { builtinModules } from "node:module";
import { posix } from "node:path";
import { test } from "node:test";
import {
  codeFiles,
  coverageProblems,
  importProblems,
  mutationProblems,
  placeProblems,
  printable,
  productFiles,
  SETTINGS,
  settingsProblems,
  sourceFiles,
  testRunProblems,
  unreadProblems,
} from "./code-rules.mjs";

const messages = (problems) => problems.map(({ file, message }) => (file ? `${file}: ${message}` : message));

test("covers all code but the gates", () => {
  const code = ["eslint.config.js", "vitest.config.ts", "packages/a/src/b.ts", "tools/x.mts", "apps/a/x.CJS", "y.jsx", "docs/gates/x.ts"];
  assert.deepEqual(codeFiles([...code, "gates/scripts/lib.mjs", "README.md", "packages/a/package.json", "x.tsv", "jsx"]), code);
  assert.deepEqual(productFiles(code), ["packages/a/src/b.ts", "apps/a/x.CJS"]);
  assert.deepEqual(sourceFiles(["packages/a/src/b.ts", "apps/a/src/c/d.ts", "packages/a/test/b.test.ts", "packages/a/x.ts", "eslint.config.js"]), ["packages/a/src/b.ts", "apps/a/src/c/d.ts"]);
});

test("lets only known files stand in a package, and only known kinds outside", () => {
  const good = [
    "packages/core/src/index.ts", "apps/cli-2/src/a/b_c/d-e.ts", "packages/core/test/a.test.ts", "packages/core/test/deep/help.ts",
    "packages/core/README.md", "apps/cli/package.json", "eslint.config.js", "vitest.config.ts", "dependency-cruiser.config.js", "stryker.config.js",
    "gates/scripts/lib.mjs", "gates/tools/x.py", "docs/x.md", "README.md", "package.json", "pnpm-lock.yaml", ".github/x.yml", "LICENSE",
    ".github/CODEOWNERS", ".gitignore", ".prettierrc.json",
  ];
  assert.deepEqual(placeProblems(good), []);
  const product = [
    "packages/core/index.ts", "packages/index.ts", "packages/core/lib/a.ts", "packages/a/b/src/c.ts", "packages/core/src/a.js",
    "packages/core/src/a.mts", "packages/core/src/a.tsx", "packages/core/src/a.TS", "packages/core/src/a.d.ts", "Packages/core/src/a.ts",
    "packages/core/test/a.test.js", "packages/core/tests/a.test.ts", "apps/cli/src/a.test.ts", "packages/core/test/a.spec.ts",
    "packages/core/src/engine.py", "packages/core/index.html", "packages/core/src/package.json", "packages/core/tsconfig.json",
    "packages/core/src/Makefile", "packages/README.md",
  ];
  const found = placeProblems(product);
  assert.deepEqual(found.map(({ file }) => file), product);
  assert.ok(found.every(({ message }) => message.startsWith("product code must be a .ts file in <package>/src/ or <package>/test/")));
  const elsewhere = ["engine.ts", "docs/x.js", "docs/eslint.config.js", "tools/a.mts", "tools/engine.py", "page.html", "run", "docs/LICENSE", ".prettierignore", "eslint-suppressions.json", "docs/package.json", "x.mdx", "x.yamls", "mdx", "Gates/x.py"];
  assert.deepEqual(placeProblems(elsewhere).map(({ file }) => file), elsewhere);
  assert.ok(placeProblems(elsewhere).every(({ message }) => message.startsWith("this kind of file may not stand here")));
});

test("wants every settings file to be the same as the gate's copy", () => {
  const same = Object.fromEntries(SETTINGS.flatMap((file) => [[file, file], [`gates/settings/${file}`, file]]));
  const found = (change) => messages(settingsProblems((path) => ({ ...same, ...change })[path] ?? null));
  assert.deepEqual(found({}), []);
  assert.equal(SETTINGS.length, 6);
  for (const file of SETTINGS) {
    const wrong = [`${file}: these settings aren't the same as gates/settings/${file}`];
    assert.deepEqual(found({ [file]: `${file} ` }), wrong);
    assert.deepEqual(found({ [file]: null }), wrong);
    assert.deepEqual(found({ [file]: null, [`gates/settings/${file}`]: null }), wrong);
  }
});

test("reports a file the tool didn't read", () => {
  const read = ["node_modules/typescript/lib/lib.es5.d.ts", "a.ts", "packages/a/src/b.ts", ""];
  assert.deepEqual(unreadProblems(["a.ts", "packages/a/src/b.ts"], read, "x.json"), []);
  assert.deepEqual(messages(unreadProblems(["a.ts", "b.ts", "packages/a/src/B.ts"], read, "x.json")), [
    "b.ts: x.json leaves this file out, so this check can't see it",
    "packages/a/src/B.ts: x.json leaves this file out, so this check can't see it",
  ]);
});

test("leaves out a line that holds a possible ID or card number", () => {
  const number = ["800101", "5009087"].join("");
  const hidden = "(line not shown: it holds a possible ID or card number)";
  assert.equal(printable(`a.ts\npackages/a/src/${number}.ts\r\n  Type "${number}" is wrong\nb 12`), `a.ts\n${hidden}\n${hidden}\nb 12`);
  assert.equal(printable(""), "");
});

test("reports every broken import rule, and files that weren't read", () => {
  const violation = { from: "a.ts", to: "b.ts", rule: { name: "no-cycle", severity: "error" } };
  const report = (violations, ...read) => ({ summary: { violations }, modules: read.map((source) => ({ source, dependencies: [] })) });
  assert.deepEqual(importProblems(["a.ts"], report([], "a.ts", "node_modules/x/index.js"), {}), []);
  assert.deepEqual(messages(importProblems(["a.ts"], report([violation], "a.ts"), {})), ["a.ts: no-cycle: uses b.ts"]);
  // Linux keeps only the last 8 bits of an exit code, so a tool that counts its errors there would report 256 of them as 0.
  assert.equal(importProblems(["a.ts"], report(Array(256).fill(violation), "a.ts"), {}).length, 256);
  assert.match(messages(importProblems(["a.ts", "c.ts"], report([], "a.ts"), {}))[0], /^c\.ts: dependency-cruiser\.config\.js leaves this file out/);
});

test("lets code import its own package, Node, and what it declares", () => {
  const manifests = {
    ".": { devDependencies: { vitest: "1", "top-tool": "1" }, dependencies: { "top-code": "1" } },
    "packages/a": { exports: "./src/index.ts", dependencies: { "@x/used": "1", plain: "1" }, devDependencies: { "own-tool": "1", tools: "npm:vitest@5.1.2" } },
  };
  const why = (file, module, coreModule = false, resolved = module.startsWith(".") ? posix.join(posix.dirname(file), module) : "node_modules/x/index.js", dependencyTypes = undefined) => {
    const report = { summary: { violations: [] }, modules: [{ source: file, dependencies: [{ module, resolved, coreModule, dependencyTypes }] }, { source: "other.js", dependencies: [{ module: "nope" }] }] };
    const [problem, ...more] = importProblems([file], report, manifests);
    assert.deepEqual(more, []);
    if (problem) assert.ok(problem.message.startsWith(`imports "${module}": `) && problem.file === file);
    return problem?.message.slice(`imports "${module}": `.length);
  };
  const [src, helper, test] = ["packages/a/src/x/b.ts", "packages/a/test/help.ts", "packages/a/test/b.test.ts"];
  for (const module of ["./c.ts", "../index.ts", "../../package.json", "@x/used", "@x/used/part", "plain", "plain/part.js"]) assert.equal(why(src, module), undefined, module);
  const refused = "product code may not use this module of Node's; SPEC-0006 has the list of those it may";
  for (const module of ["path", "node:path", "node:path/posix", "node:util"]) for (const file of [src, helper, test]) assert.equal(why(file, module, true), undefined, module);
  const allowed = builtinModules.filter((module) => why(src, module, true) === undefined);
  const roots = new Set(allowed.map((module) => module.split("/")[0]));
  assert.deepEqual([...roots].sort(), ["assert", "buffer", "crypto", "events", "path", "perf_hooks", "readline", "stream", "timers", "url", "util"]);
  for (const module of ["fs", "node:fs/promises"]) {
    assert.equal(why("apps/b/src/x/c.ts", module, true), undefined);
    const onlyApps = "only the src/ of an app may use it; pass the content of a file as an argument";
    for (const file of [src, helper, test, "apps/b/test/c.test.ts"]) assert.equal(why(file, module, true), onlyApps, file);
  }
  assert.equal(why(src, "fs", true, "fs", ["core", "type-only"]), undefined);
  assert.equal(why(src, "vm", true, "vm", ["core", "import"]), refused);
  for (const module of ["child_process", "node:child_process", "node:process", "node:sqlite", "node:vm", "node:worker_threads", "node:new", "node:fsx"]) {
    for (const file of [src, test, "apps/b/src/c.ts"]) assert.equal(why(file, module, true), refused, module);
  }
  for (const file of [helper, test]) for (const module of ["../src/b.ts", "own-tool", "plain"]) assert.equal(why(file, module), undefined, module);
  assert.equal(why(test, "vitest"), undefined);

  const path = "a path may not lead out of the package; declare the other package and import it by name";
  for (const module of ["../../../b/src/index.ts", "../../../ab/x.ts", "../../../../engine.ts", "../../node_modules/plain/x.js", "../../../../node_modules/vitest/x.js"]) {
    assert.equal(why(src, module), path, module);
  }
  assert.equal(why(src, "./c.js", false, "packages/a/src/x/c.ts"), "Node wouldn't find it; write the path of packages/a/src/x/c.ts itself");
  assert.equal(why(src, "./c", false, "./c"), "Node wouldn't find it; write the path of ./c itself");
  assert.equal(why(test, "tools"), "it is declared under another name than its own, so these rules can't judge it");
  const undeclared = "packages/a/package.json doesn't declare it for this use";
  for (const module of ["own-tool", "top-tool", "top-code", "@x/other", "plainer", "toString", "#in", "/x.ts", "file:///x.ts", "@x"]) assert.equal(why(src, module), undeclared, module);
  for (const module of ["top-code", "top-tool"]) assert.equal(why(test, module), undeclared);
  assert.equal(why("apps/b/src/c.ts", "plain"), undeclared.replace("packages/a", "apps/b"));
  for (const file of [src, helper]) for (const module of ["vitest", "vitest/config"]) assert.match(why(file, module), /^only a \.test\.ts file/);
  const plain = 'use Vitest as import { test } from "vitest"';
  assert.equal(why(test, "vitest/node"), plain);
  for (const module of ["module", "node:module"]) assert.equal(why(src, module, true), "it can load code in ways these rules can't see");
  for (const module of ["assert", "node:assert", "node:assert/strict"]) {
    for (const file of [helper, test]) assert.match(why(file, module, true), /^tests check with expect\(\)/);
    assert.equal(why(src, module, true), undefined);
  }
  for (const resolved of ["packages/b/src/index.ts", "../x/node_modules/y/z.js"]) assert.equal(why(src, "plain", false, resolved), undefined);
  for (const resolved of ["gates/lib/x.ts", "../x.ts", "tools/packages/x.ts", "not_node_modules/x.ts"]) {
    assert.equal(why(src, "plain", false, resolved), `it leads to ${resolved}, outside packages/ and apps/`);
  }
  assert.equal(why(src, "own-tool", false, "own-tool"), undeclared); // not installed, so it leads nowhere
  for (const file of [src, helper, test]) for (const module of ["test", "node:test", "test/reporters"]) assert.match(why(file, module, true), /^tests use Vitest/);
});

test("lets code use types that are published by themselves", () => {
  const declared = { "@types/foo": "1", "@types/x__y": "1", "@types/odd": "npm:other@1" };
  const why = (module, types, { where = "dependencies", dependencyTypes = ["npm", "type-only"], file = "packages/a/src/b.ts" } = {}) => {
    const resolved = `node_modules/.pnpm/p/node_modules/${types}/index.d.ts`;
    const report = { summary: { violations: [] }, modules: [{ source: file, dependencies: [{ module, resolved, coreModule: false, dependencyTypes }] }] };
    return importProblems([file], report, { "packages/a": { exports: "./src/index.ts", [where]: declared } }).map(({ message }) => message.split(": ")[1]);
  };
  assert.deepEqual(why("foo", "@types/foo"), []);
  assert.deepEqual(why("foo/part", "@types/foo"), []);
  assert.deepEqual(why("@x/y", "@types/x__y"), []);
  const undeclared = ["packages/a/package.json doesn't declare it for this use"];
  assert.deepEqual(why("foo", "@types/foo", { dependencyTypes: ["npm"] }), undeclared); // Node would find no code
  assert.deepEqual(why("foo", "foo"), undeclared);
  assert.deepEqual(why("bar", "@types/bar"), undeclared);
  assert.deepEqual(why("foo", "@types/foo", { where: "devDependencies" }), undeclared);
  assert.deepEqual(why("foo", "@types/foo", { where: "devDependencies", file: "packages/a/test/b.test.ts" }), []);
  assert.deepEqual(why("odd", "@types/odd"), ["it is declared under another name than its own, so these rules can't judge it"]);
});

test("wants one entry in every package, the same for everyone", () => {
  const found = (folder, exports) => messages(importProblems([], { summary: { violations: [] }, modules: [] }, { [folder]: { exports } }));
  assert.deepEqual(found("packages/a", "./src/index.ts"), []);
  for (const wrong of [undefined, "./src/other.ts", { default: "./src/index.ts" }, ["./src/index.ts"]]) {
    assert.deepEqual(found("packages/a", wrong), ['packages/a/package.json: "exports" must be "./src/index.ts"']);
    for (const folder of ["apps/a", "."]) assert.deepEqual(found(folder, wrong), []);
  }
});

test("wants every test file to run, and every test to pass the first time", () => {
  const file = "packages/a/test/b.test.ts";
  const files = [file, "packages/a/test/help.ts", "packages/a/src/b.ts"];
  const ran = (change) => ({ file, name: "x", state: "passed", fails: false, retry: false, ...change });
  const found = (...tests) => messages(testRunProblems(files, tests));
  assert.deepEqual(found(ran()), []);
  for (const state of ["skipped", "failed", "pending", "anything"]) {
    assert.deepEqual(found(ran(), ran({ name: "y", state })), [`${file}: the test "y" didn't pass (${state})`]);
  }
  assert.deepEqual(found(ran({ fails: true })), [`${file}: the test "x" is expected to fail`]);
  assert.deepEqual(found(ran({ retry: true })), [`${file}: the test "x" may be tried again after it fails`]);
  assert.deepEqual(found(ran({ file: "packages/a/test/c.test.ts" })), [`${file}: no test in this file ran`]);
  assert.deepEqual(found(), [`${file}: no test in this file ran`, "no test ran"]);
  assert.deepEqual(messages(testRunProblems(["packages/a/src/b.ts"], [])), ["no test ran"]);
  assert.deepEqual(found(ran(), ran({ name: "y" }), ran({ file: "packages/a/test/c.test.ts" })), []);
  assert.deepEqual(found(ran(), ran({ name: "y" }), ran(), ran()), Array(2).fill(`${file}: another test in this file is also called "x"`));
  assert.deepEqual(found(ran(), ran({ name: " x " })), [`${file}: another test in this file is also called " x "`]);
});

test("wants every test to fail for a change, and enough changes noticed in every package", () => {
  const [src, test] = ["packages/a/src/b.ts", "packages/a/test/b.test.ts"];
  const tests = { [test]: { tests: [{ id: "0", name: "x" }, { id: "1", name: "y" }] } };
  const killed = (...killedBy) => ({ status: "Killed", killedBy });
  const idle = (name) => `${test}: the test "${name}" fails for none of the changes to the code, so nothing shows that it can`;
  const all = Array(4).fill(killed("0", "1"));
  const found = (files, testFiles = tests) => messages(mutationProblems([src, test, "packages/a/test/help.ts"], { files, testFiles }, 80));
  assert.deepEqual(found({ [src]: { mutants: all } }), []);
  const loading = "An error occurred outside of a test run: C:/a b/packages/a/test/b.test.ts: x";
  const killed9 = "An error occurred outside of a test run: Error: [vitest-pool]: Worker forks emitted error in /a/b.test.ts: x";
  const crash = { status: "RuntimeError", statusReason: `Test runner crashed. Last time the error message was: ${loading}` };
  for (const missed of [{ status: "Survived" }, { status: "NoCoverage", statusReason: loading }, { status: "Ignored" }, { status: "RuntimeError" }, { status: "RuntimeError", statusReason: killed9 }, crash]) {
    assert.deepEqual(found({ [src]: { mutants: [...all, missed] } }), []);
    assert.deepEqual(found({ [src]: { mutants: [...all, missed, missed] } }), ["packages/a: tests notice 4 of 6 changes to the code, and 80% is the least"]);
  }
  for (const noticed of [{ status: "Timeout" }, { status: "RuntimeError", statusReason: loading }, { status: "RuntimeError", statusReason: loading.replace("C:", "") }]) {
    assert.deepEqual(found({ [src]: { mutants: [...all, noticed, noticed] } }), []);
    assert.deepEqual(found({ [src]: { mutants: [noticed] } }), [idle("x"), idle("y")]);
  }
  assert.equal(found({ [src]: { mutants: [...Array(79).fill(killed("0", "1")), ...Array(21).fill({ status: "Survived" })] } }).length, 1);
  // Another package can't make up for one, and another file of the same package can.
  const poor = { mutants: [killed("0", "1"), { status: "Survived" }] };
  assert.deepEqual(found({ [src]: { mutants: all }, "packages/ab/src/b.ts": { mutants: [...poor.mutants, ...poor.mutants] } }), ["packages/ab: tests notice 2 of 4 changes to the code, and 80% is the least"]);
  assert.deepEqual(found({ [src]: { mutants: all }, "packages/a/src/c.ts": poor }), []);
  assert.deepEqual(found({ [src]: { mutants: [killed("0")] } }), [idle("y")]);
  assert.deepEqual(found({}), [idle("x"), idle("y")]);
  assert.deepEqual(found({ [src]: { mutants: [killed("0", `${test}#z`)] } }), [idle("y"), `a change to the code gave a test the new name "${test}#z"; its name may not come from the code`]);
  assert.deepEqual(found({ [src]: { mutants: [{ status: "Timeout" }] } }, {}), [`${test}: stryker.config.js leaves this file out, so this check can't see it`]);
});

test("wants enough of every source file covered", () => {
  const file = "packages/a/src/b.ts";
  const part = (covered, total) => ({ covered, total });
  const found = (coverage) => messages(coverageProblems([file, "packages/a/test/b.test.ts"], coverage, 90));
  const of = (lines, branches = part(0, 0), functions = part(0, 0)) => found({ [file]: { lines, branches, functions } });
  assert.deepEqual(of(part(9, 10), part(18, 20)), []);
  assert.deepEqual(of(part(0, 0)), []); // only types
  assert.deepEqual(of(part(89, 100)), [`${file}: tests cover 89 of 100 lines, and 90% is the least`]);
  assert.deepEqual(of(part(1, 1), part(1, 2)), [`${file}: tests cover 1 of 2 branches, and 90% is the least`]);
  assert.deepEqual(of(part(7, 7), part(0, 0), part(3, 5)), [`${file}: tests cover 3 of 5 functions, and 90% is the least`]);
  assert.deepEqual(found({ "packages/a/src/c.ts": {} }), [`${file}: the coverage report leaves this file out`]);
});
