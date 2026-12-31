// Looks after main between pull requests: GitHub enforces the approved rules, and the last review of the
// whole repository is recent and left nothing important open.
// Spec: docs/specs/SPEC-0009-repository-review.md. It runs in .github/workflows/repository.yml, not in
// gates/checks.json, because it needs GitHub.
import { readFileSync } from "node:fs";
import { getAll } from "./github.mjs";
import { fail, finish } from "./lib.mjs";
import { reviewProblems, ruleProblems } from "./repository-rules.mjs";

let count = 0;
function report(problems) {
  for (const problem of problems) fail(problem);
  count += problems.length;
}

// The rules first, so that no trouble with the review can hide one that is switched off.
const approved = JSON.parse(readFileSync("gates/settings/rules-on-main.json", "utf8"));
report(ruleProblems(await getAll("/rules/branches/main"), approved));

report(reviewProblems(await getAll("/comments"), await getAll("/commits"), Date.now()));
finish("repository", count);
