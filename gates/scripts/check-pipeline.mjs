// L0 pipeline policy: every workflow is plain YAML that keeps the rules in pipeline-rules.mjs and is the
// same as the list there, every check in the register is in the layer listed for it, and CODEOWNERS gives the owner every
// file but the code and tests of the listed packages (docs/specs/SPEC-0003-pipeline-policy.md).
import { existsSync } from "node:fs";
import { fail, finish, readText, repoFiles } from "./lib.mjs";
import {
  codeownersProblems, isWorkflow, layerProblems, listProblems, workflowProblems, WORKFLOWS,
} from "./pipeline-rules.mjs";
import { loadChecks } from "./registry.mjs";

const CODEOWNERS = ".github/CODEOWNERS";
let failures = 0;

/** Reports a file's problems. One that isn't text is a problem of its own. */
function check(file, problemsIn) {
  const text = readText(file);
  const problems = text === null ? [{ message: "this file isn't text" }] : problemsIn(text);
  for (const { line, message } of problems) {
    failures++;
    fail(message, { file, line });
  }
}

const files = repoFiles().filter(isWorkflow);
for (const file of files) check(file, (text) => [...workflowProblems(file, text), ...listProblems(file, text)]);
const missing = Object.keys(WORKFLOWS).filter((file) => !files.includes(file));
for (const file of missing) fail(`${file} is missing`);
const misplaced = layerProblems(loadChecks("."));
for (const { message } of misplaced) fail(message);
failures += missing.length + misplaced.length;

if (existsSync(CODEOWNERS)) {
  check(CODEOWNERS, codeownersProblems);
} else {
  failures++;
  fail(`${CODEOWNERS} is missing`);
}

finish("pipeline policy", failures);
