// L2 code checks: format, lint and types (docs/specs/SPEC-0005-code-checks.md). The tools come
// from node_modules.
//
// Usage: node gates/scripts/check-code.mjs format|lint|types
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { relative } from "node:path";
import { codeFiles, placeProblems, printable, settingsProblems, unreadProblems } from "./code-rules.mjs";
import { fail, finish, repoFiles } from "./lib.mjs";

const what = process.argv[2];
const name = `code: ${what}`;

/** Reports the problems, and ends the check if there are any. */
function stopOn(problems) {
  for (const { message, file } of problems) fail(message, { file });
  if (problems.length > 0) finish(name, problems.length);
}

/** Runs a tool with Node and returns its output. The log shows it too, but with `quiet` only if the tool fails. */
function tool(path, args, { quiet = false } = {}) {
  const file = `node_modules/${path}`;
  if (!existsSync(file)) stopOn([{ message: `${file} is missing; run "pnpm install --frozen-lockfile"` }]);
  // Colour codes could split a number, and printable() wouldn't know it.
  const env = { ...process.env, NO_COLOR: "1" };
  const run = spawnSync(process.execPath, [file, ...args], { env, encoding: "utf8", maxBuffer: 2 ** 30 });
  if (!quiet || run.status !== 0) console.log(printable(`${run.stdout ?? ""}${run.stderr ?? ""}`));
  if (run.status !== 0) {
    stopOn([{ message: `${path.split("/")[0]} found a problem or didn't finish (exit code ${run.status})` }]);
  }
  return run.stdout;
}

const root = realpathSync.native(".");
/** A tool's full path to a file, the way repoFiles() writes it. */
const inRepo = (path) => relative(root, path).replaceAll("\\", "/");

const files = repoFiles();
const code = codeFiles(files);

const CHECKS = {
  // No ignore file: the gate names every file, and "gates/none" doesn't exist.
  format: () =>
    tool("prettier/bin/prettier.cjs", [
      "--check", "--config", ".prettierrc.json", "--no-editorconfig", "--ignore-path", "gates/none", ...code,
    ]),
  // ESLint warns about a named file that its settings ignore, so that fails too.
  lint: () => tool("eslint/bin/eslint.js", ["--config", "eslint.config.js", "--max-warnings", "0", ...code]),
  types() {
    const project = ["--project", "tsconfig.json"];
    const read = tool("typescript/bin/tsc", [...project, "--listFilesOnly"], { quiet: true });
    stopOn(unreadProblems(code, read.split(/\r?\n/).map(inRepo), "tsconfig.json"));
    tool("typescript/bin/tsc", project);
  },
};

if (!Object.hasOwn(CHECKS, what ?? "")) {
  console.log(`usage: node gates/scripts/check-code.mjs ${Object.keys(CHECKS).join("|")}`);
  process.exit(2);
}
stopOn(placeProblems(files));
stopOn(settingsProblems((path) => (existsSync(path) ? readFileSync(path, "utf8") : null)));
CHECKS[what]();
finish(name, 0);
