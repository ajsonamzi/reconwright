// Tests of check-code.mjs, with stand-ins for the tools, so they need no installed packages.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SETTINGS } from "./code-rules.mjs";
import { withoutGitVariables } from "./lib.mjs";

const SCRIPT = fileURLToPath(new URL("check-code.mjs", import.meta.url));
const TOOLS = {
  format: "prettier/bin/prettier.cjs",
  lint: "eslint/bin/eslint.js",
  types: "typescript/bin/tsc",
  imports: "dependency-cruiser/bin/dependency-cruiser.mjs",
  "unit-tests": "vitest/vitest.mjs",
  mutation: "@stryker-mutator/core/bin/stryker.js",
};
const PRODUCT = { "packages/a/src/b.ts": "", "packages/a/test/b.test.ts": "" };
const CONFIGS = SETTINGS.filter((file) => /\.[jt]s$/.test(file));
const RAN = { file: "packages/a/test/b.test.ts", name: "x", state: "passed", fails: false, retry: false };
const FULL = { "packages/a/src/b.ts": { lines: { covered: 9, total: 10 }, branches: { covered: 9, total: 10 }, functions: { covered: 9, total: 10 } } };
const NOTICED = {
  files: { "packages/a/src/b.ts": { mutants: [{ status: "Killed", killedBy: ["0"] }] } },
  testFiles: { "packages/a/test/b.test.ts": { tests: [{ id: "0", name: "x" }] } },
};

/**
 * Runs a check in a repository with these files. The stand-in for its tool prints its arguments and
 * exits. It says it read the files in `read`, ran `tests`, covered `coverage`, found `violations` and
 * `noticed` changes to the code.
 */
function check(what, setup = {}) {
  const { files = PRODUCT, settings = {}, installed = true, status = 0, says = "" } = setup;
  const { read = [...CONFIGS, ...Object.keys(files)], tests = [RAN], coverage = FULL, violations = [], imports = [], noticed = NOTICED } = setup;
  const dir = mkdtempSync(join(tmpdir(), "code-"));
  try {
    const standIn = `const fs = require("fs"), path = require("path"), args = process.argv.slice(2);
const { read, tests, coverage, violations, imports, noticed } = ${JSON.stringify({ read, tests, coverage, violations, imports, noticed })};
if (args.includes("--listFilesOnly")) for (const file of read) console.log(path.resolve(file));
else (args.includes("json") ? console.error : console.log)("ran: " + args.join(" "));
if (args.includes("json")) console.log(JSON.stringify({ summary: { violations }, modules: read.map((source) => ({ source, dependencies: imports })) }));
const dir = args.find((arg) => arg.startsWith("--coverage.reportsDirectory="));
if (dir) {
  fs.writeFileSync(process.env.UNIT_TEST_REPORT, JSON.stringify(tests.map((test) => ({ ...test, file: path.resolve(test.file) }))));
  const summary = Object.fromEntries(Object.entries(coverage).map(([file, part]) => [path.resolve(file), part]));
  fs.writeFileSync(path.join(dir.split("=")[1], "coverage-summary.json"), JSON.stringify({ total: {}, ...summary }));
}
if (args.includes("--mutate") && noticed) {
  fs.mkdirSync("reports/mutation", { recursive: true });
  fs.writeFileSync("reports/mutation/mutation.json", JSON.stringify(noticed));
}
(args.includes("json") ? console.error : console.log)(${JSON.stringify(says)} + " " + process.env.NO_COLOR);
console.error("summary: " + (process.env.GITHUB_ACTIONS + process.env.GITHUB_STEP_SUMMARY));
console.error("also " + ${JSON.stringify(says)});
process.exit(${status});`;
    // ".mjs" tools are modules, where require doesn't exist by itself.
    const asModule = `import { createRequire } from "node:module"; const require = createRequire(import.meta.url);\n${standIn}`;
    const all = { ".gitignore": "node_modules\nreports\n", "package.json": '{ "devDependencies": { "tool": "1" } }', ...files };
    for (const file of SETTINGS) all[file] = all[`gates/settings/${file}`] = "{}";
    Object.assign(all, settings);
    for (const tool of installed ? Object.values(TOOLS) : []) {
      all[`node_modules/${tool}`] = tool.endsWith(".mjs") ? asModule : standIn;
    }
    for (const [file, text] of Object.entries(all)) {
      mkdirSync(join(dir, dirname(file)), { recursive: true });
      writeFileSync(join(dir, file), text);
    }
    const env = withoutGitVariables();
    delete env.GITHUB_ACTIONS;
    env.GITHUB_STEP_SUMMARY = "there";
    execFileSync("git", ["init", "-q"], { cwd: dir, env });
    const run = spawnSync(process.execPath, [SCRIPT, what], { cwd: dir, env, encoding: "utf8" });
    return { status: run.status, output: run.stdout + run.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const passes = (what, setup) => {
  const { status, output } = check(what, setup);
  assert.equal(status, 0, output);
  return output;
};
const fails = (what, setup, reason) => {
  const { status, output } = check(what, setup);
  assert.equal(status, 1, output);
  assert.match(output, reason);
};

test("gives each tool its files and the limits", () => {
  const code = "dependency-cruiser.config.js eslint.config.js packages/a/src/b.ts packages/a/test/b.test.ts stryker.config.js vitest.config.ts";
  // The output of dependency-cruiser is shown only when it fails.
  const output = (what) => (what === "imports" ? check(what, { status: 1 }).output : passes(what));
  const argumentsOf = (what) => {
    const shown = output(what);
    assert.match(shown, /^ran: /m, `${what} showed no arguments: ${shown}`);
    return /^ran: (.*)$/m.exec(shown)[1];
  };
  const ran = Object.fromEntries(Object.keys(TOOLS).map((what) => [what, argumentsOf(what)]));
  const ignored = /--ignore-path (\S+)/.exec(ran.format)[1];
  assert.equal(ran.format.replace(ignored, "(new)"), `--check --config .prettierrc.json --no-editorconfig --ignore-path (new) ${code}`);
  assert.ok(!existsSync(ignored));
  assert.equal(ran.lint, `--config eslint.config.js --max-warnings 0 ${code}`);
  assert.equal(ran.types, "--project tsconfig.json");
  assert.equal(ran.imports, "--config dependency-cruiser.config.js --output-type json packages/a/src/b.ts packages/a/test/b.test.ts");
  assert.equal(ran.mutation, "run stryker.config.js --mutate packages/a/src/b.ts");
  const options = ["--allowOnly=false", "--retry=0", "--passWithNoTests=false", "--update=none", "--dangerouslyIgnoreUnhandledErrors=false", "--coverage.enabled"];
  for (const option of options) {
    assert.ok(ran["unit-tests"].split(" ").includes(option), option);
  }
});

test("fails when a tool fails or isn't installed", () => {
  for (const what of Object.keys(TOOLS)) {
    fails(what, { status: 1 }, /found a problem or didn't finish \(exit code 1\)/);
    fails(what, { installed: false }, /is missing; run "pnpm install --frozen-lockfile"/);
  }
});

test("shows what a tool says, but no ID or card number", () => {
  const number = ["800101", "5009087"].join("");
  for (const what of Object.keys(TOOLS)) {
    for (const status of [0, 1]) {
      const { output } = check(what, { status, says: `an error\n${number}` });
      assert.ok(!output.includes(number), what);
      if (what === "imports" && status === 0) continue; // the gate reads its report and shows only the problems
      if (what !== "types" || status === 1) assert.match(output, /an error/);
      assert.match(output, /line not shown/);
    }
    const { output } = check(what, { says: "colour", status: what === "imports" ? 1 : 0 });
    assert.match(output, /^colour 1$/m);
    assert.match(output, /^also colour$/m);
  }
  const { output } = check("unit-tests", { tests: [{ ...RAN, name: number, state: "skipped" }] });
  assert.match(output, /line not shown/);
  assert.ok(!output.includes(number));
  const odd = check("mutation", { files: { ...PRODUCT, [`packages/a/src/${number}.ts`]: "" } });
  assert.match(odd.output, /line not shown/);
  assert.ok(!odd.output.includes(number));
  const broken = check("imports", { files: { ...PRODUCT, "packages/a/package.json": `{ "name": ${number} x }` } });
  assert.match(broken.output, /packages\/a\/package\.json: this file can't be read as JSON/);
  assert.ok(!broken.output.includes(number));
  assert.equal(broken.status, 1);
});

test("fails on code in the wrong place, whichever check runs", () => {
  for (const what of Object.keys(TOOLS)) fails(what, { files: { "apps/a/b.js": "" } }, /apps\/a\/b\.js: product code must be/);
});

test("without packages, checks the settings and says what it can't check", () => {
  for (const what of ["format", "lint", "types"]) assert.match(passes(what, { files: {} }), /^ran: /m);
  for (const what of ["imports", "unit-tests", "mutation"]) assert.match(passes(what, { files: {}, installed: false }), /nothing to check yet/);
  for (const what of Object.keys(TOOLS)) {
    fails(what, { files: {}, settings: { "tsconfig.json": "{ }" } }, /tsconfig\.json: these settings aren't the same as/);
  }
});

test("fails on what a tool's own report shows, whatever its exit code", () => {
  const leftOut = { read: [...CONFIGS, "packages/a/src/b.ts"] };
  fails("types", leftOut, /packages\/a\/test\/b\.test\.ts: tsconfig\.json leaves this file out/);
  fails("imports", leftOut, /packages\/a\/test\/b\.test\.ts: dependency-cruiser\.config\.js leaves this file out/);
  fails("imports", { violations: [{ from: "x.ts", to: "y.ts", rule: { name: "no-cycle" } }] }, /x\.ts: no-cycle: uses y\.ts/);
  const files = { "packages/a/test/b.test.ts": "", "packages/a/package.json": '{ "exports": "./src/index.ts", "devDependencies": { "own": "1" } }' };
  const uses = (...names) => ({ files, imports: names.map((module) => ({ module, resolved: "node_modules/x.js", coreModule: false })) });
  passes("imports", uses("vitest", "own"));
  fails("imports", uses("own", "tool"), /packages\/a\/test\/b\.test\.ts: imports "tool": packages\/a\/package\.json doesn't declare it/);
  fails("unit-tests", { tests: [{ ...RAN, state: "skipped" }] }, /the test "x" didn't pass \(skipped\)/);
  fails("unit-tests", { tests: [] }, /no test ran/);
  fails("unit-tests", { coverage: {} }, /packages\/a\/src\/b\.ts: the coverage report leaves this file out/);
  const low = { covered: 89, total: 100 };
  fails("unit-tests", { coverage: { "packages/a/src/b.ts": { lines: low, branches: low, functions: low } } }, /tests cover 89 of 100 branches, and 90%/);
  const mutants = [{ status: "Killed", killedBy: ["0"] }];
  const survivors = (missed) => ({ noticed: { ...NOTICED, files: { "packages/a/src/b.ts": { mutants: [...Array(100 - missed).fill(mutants[0]), ...Array(missed).fill({ status: "Survived" })] } } } });
  passes("mutation", survivors(20));
  fails("mutation", survivors(21), /packages\/a: tests notice 79 of 100 changes to the code, and 80%/);
  assert.match(passes("mutation"), /^summary: $/m);
  const passesOn = { files: { ...PRODUCT, "packages/a/src/index.ts": "" } };
  assert.match(passes("mutation", passesOn), /^nothing to change in packages\/a\/src\/index\.ts$/m);
  const stale = { files: { ...PRODUCT, "reports/mutation/mutation.json": JSON.stringify(NOTICED) }, noticed: null };
  fails("mutation", stale, /mutation\.json: this file can't be read as JSON/);
});

test("refuses an unknown check", () => {
  for (const what of ["", "toString"]) assert.equal(check(what).status, 2);
});
