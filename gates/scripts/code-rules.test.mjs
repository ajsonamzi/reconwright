// Tests of the code checks' rules (docs/specs/SPEC-0005-code-checks.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { codeFiles, placeProblems, printable, SETTINGS, settingsProblems, unreadProblems } from "./code-rules.mjs";

const messages = (problems) => problems.map(({ file, message }) => (file ? `${file}: ${message}` : message));

test("covers all code but the gates", () => {
  const code = ["eslint.config.js", "vitest.config.ts", "packages/a/src/b.ts", "tools/x.mts", "apps/a/x.CJS", "y.jsx", "docs/gates/x.ts"];
  assert.deepEqual(codeFiles([...code, "gates/scripts/lib.mjs", "README.md", "packages/a/package.json", "x.tsv", "jsx"]), code);
});

test("lets only known files stand in a package, and only known kinds outside", () => {
  const good = [
    "packages/core/src/index.ts", "apps/cli-2/src/a/b_c/d-e.ts", "packages/core/test/a.test.ts", "packages/core/test/deep/help.ts",
    "packages/core/README.md", "apps/cli/package.json", "eslint.config.js", "tsconfig.json",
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
  assert.equal(SETTINGS.length, 3);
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
