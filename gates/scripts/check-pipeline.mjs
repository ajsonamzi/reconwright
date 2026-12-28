// L0 pipeline policy: every workflow is plain YAML that keeps the rules in pipeline-rules.mjs, and
// CODEOWNERS gives the owner alone the paths that matter (docs/specs/SPEC-0003-pipeline-policy.md).
import { existsSync } from "node:fs";
import { fail, finish, readText, repoFiles } from "./lib.mjs";
import { codeownersProblems, isWorkflow, workflowProblems } from "./pipeline-rules.mjs";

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
for (const file of files) check(file, (text) => workflowProblems(file, text));
if (files.length === 0) {
  failures++;
  fail("no workflows found under .github/workflows");
}

if (existsSync(CODEOWNERS)) {
  check(CODEOWNERS, codeownersProblems);
} else {
  failures++;
  fail(`${CODEOWNERS} is missing`);
}

finish("pipeline policy", failures);
