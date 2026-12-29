// L2 code checks: format, lint, types, imports and unit tests with coverage
// (docs/specs/SPEC-0005-code-checks.md and SPEC-0006-imports-and-unit-tests.md). The tools come from
// node_modules.
//
// Usage: node gates/scripts/check-code.mjs format|lint|types|imports|unit-tests
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  codeFiles,
  coverageProblems,
  importProblems,
  placeProblems,
  printable,
  productFiles,
  settingsProblems,
  testRunProblems,
  unreadProblems,
} from "./code-rules.mjs";
import { fail, finish, repoFiles } from "./lib.mjs";

const COVERAGE = 90; // per cent of lines, of branches and of functions, in every file

const what = process.argv[2];
const name = `code: ${what}`;

/** Reports the problems, and ends the check if there are any. */
function stopOn(problems) {
  for (const { message, file } of problems) fail(printable(message), { file });
  if (problems.length > 0) finish(name, problems.length);
}

/** Runs a tool with Node and returns its output. The log shows it too, but with `quiet` only if the tool fails. */
function tool(path, args, { quiet = false, env = {} } = {}) {
  const file = `node_modules/${path}`;
  if (!existsSync(file)) stopOn([{ message: `${file} is missing; run "pnpm install --frozen-lockfile"` }]);
  // Colour codes could split a number, and printable() wouldn't know it.
  const run = spawnSync(process.execPath, [file, ...args], {
    encoding: "utf8",
    maxBuffer: 2 ** 30,
    env: { ...process.env, ...env, NO_COLOR: "1" },
  });
  if (!quiet || run.status !== 0) console.log(printable(`${run.stdout ?? ""}${run.stderr ?? ""}`));
  if (run.status !== 0) {
    stopOn([{ message: `${path.split("/")[0]} found a problem or didn't finish (exit code ${run.status})` }]);
  }
  return run.stdout;
}

/** The content of a JSON file. Node's own error would print some of it to the public log. */
function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return stopOn([{ file, message: "this file can't be read as JSON" }]);
  }
}
const root = realpathSync.native(".");
/** A tool's full path to a file, the way repoFiles() writes it. */
const inRepo = (path) => relative(root, path).replaceAll("\\", "/");

const files = repoFiles();
const code = codeFiles(files);
const product = productFiles(files);

const CHECKS = {
  // No ignore file: the gate names every file, and nothing has this new name.
  format: () =>
    tool("prettier/bin/prettier.cjs", [
      "--check", "--config", ".prettierrc.json", "--no-editorconfig", "--ignore-path", join(tmpdir(), randomUUID()), ...code,
    ]),
  // ESLint warns about a named file that its settings ignore, so that fails too.
  lint: () => tool("eslint/bin/eslint.js", ["--config", "eslint.config.js", "--max-warnings", "0", ...code]),
  types() {
    const project = ["--project", "tsconfig.json"];
    const read = tool("typescript/bin/tsc", [...project, "--listFilesOnly"], { quiet: true });
    stopOn(unreadProblems(code, read.split(/\r?\n/).map(inRepo), "tsconfig.json"));
    tool("typescript/bin/tsc", project);
  },
  imports() {
    const args = ["--config", "dependency-cruiser.config.js", "--output-type", "json", ...product];
    const report = tool("dependency-cruiser/bin/dependency-cruiser.mjs", args, { quiet: true });
    const manifests = files.filter((file) => basename(file) === "package.json").map((file) => [dirname(file), readJson(file)]);
    stopOn(importProblems(product, JSON.parse(report), Object.fromEntries(manifests)));
  },
  "unit-tests"() {
    const dir = mkdtempSync(join(tmpdir(), "unit-tests-"));
    process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
    const report = join(dir, "tests.json");
    const reporter = fileURLToPath(new URL("unit-test-reporter.mjs", import.meta.url));
    const args = [
      "run", "--config", "vitest.config.ts", "--allowOnly=false", "--retry=0", "--passWithNoTests=false", "--update=none",
      "--dangerouslyIgnoreUnhandledErrors=false", "--reporter=default", `--reporter=${reporter}`,
      "--coverage.enabled", `--coverage.reportsDirectory=${dir}`, "--coverage.reporter=text", "--coverage.reporter=json-summary",
    ];
    tool("vitest/vitest.mjs", args, { env: { UNIT_TEST_REPORT: report } });
    stopOn(testRunProblems(product, readJson(report).map((test) => ({ ...test, file: inRepo(test.file) }))));
    const coverage = Object.entries(readJson(join(dir, "coverage-summary.json")));
    stopOn(coverageProblems(product, Object.fromEntries(coverage.map(([file, part]) => [inRepo(file), part])), COVERAGE));
  },
};
const NEEDS_PRODUCT_CODE = ["imports", "unit-tests"];

if (!Object.hasOwn(CHECKS, what ?? "")) {
  console.log(`usage: node gates/scripts/check-code.mjs ${Object.keys(CHECKS).join("|")}`);
  process.exit(2);
}
stopOn(placeProblems(files));
stopOn(settingsProblems((path) => (existsSync(path) ? readFileSync(path, "utf8") : null)));
if (product.length === 0 && NEEDS_PRODUCT_CODE.includes(what)) {
  console.log("No code in packages/ or apps/: nothing to check yet.");
} else {
  CHECKS[what]();
}
finish(name, 0);
