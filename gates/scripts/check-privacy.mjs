// L1: no value that could be a real South African ID number or card number, in files, file
// paths, commits or pull request text, unless it is on the reviewed allowlist.
// Spec: docs/specs/SPEC-0001-privacy-scan.md.
import { readFileSync } from "node:fs";
import { addedByCommit, changeTexts, fail, finish, readText, repoFiles } from "./lib.mjs";
import { allowlistProblems, findPersonalNumbers } from "./privacy-rules.mjs";

const ALLOWLIST = "gates/privacy/allowlist.json";
const LABELS = { "sa-id": "South African ID number", card: "card number" };
let failures = 0;

/** The permitted values. A list with any problem fails the check and permits nothing. */
function readAllowlist() {
  let list;
  let problems;
  try {
    list = JSON.parse(readFileSync(ALLOWLIST, "utf8"));
    problems = allowlistProblems(list);
  } catch {
    // The parser's own message quotes the file, so it is never printed.
    problems = ["the allowlist is missing or isn't valid JSON"];
  }
  for (const problem of problems) {
    failures++;
    fail(problem, { file: ALLOWLIST });
  }
  return new Set(problems.length > 0 ? [] : list.values.map((entry) => entry.value));
}

const allowed = readAllowlist();
const unlisted = (text) => findPersonalNumbers(text).filter(({ digits }) => !allowed.has(digits));

/** Reports a value by its last four digits only: CI logs are public. */
function report({ digits, kind }, place, where) {
  failures++;
  fail(`unlisted ${LABELS[kind]} ending ${digits.slice(-4)} found${place}`, where);
}

for (const file of repoFiles()) {
  const inPath = unlisted(file);
  for (const value of inPath) report(value, " in a file's path");
  const text = readText(file);
  if (text === null) continue;
  for (const value of unlisted(text)) {
    // Naming the file would print the number in its path in full.
    if (inPath.length > 0) report(value, " in a file whose path also holds one");
    else report(value, "", { file, line: value.line });
  }
}
for (const { place, text } of [...changeTexts(), ...addedByCommit()]) {
  for (const value of unlisted(text)) report(value, ` in ${place}`);
}

finish("privacy scan", failures);
