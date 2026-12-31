// L1: no value that could be a real South African ID number or card number, in files, file
// paths, commits or pull request text, unless it is on the reviewed allowlist. And no commit
// with a time in a local time zone, because that hints at where its author is.
// Spec: docs/specs/SPEC-0001-privacy-scan.md.
import { readFileSync } from "node:fs";
import { changedFilesByCommit, changeTexts, commitsNotInUtc, fail, finish, readText, repoFiles } from "./lib.mjs";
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
/** Reports unlisted values by their last four digits only: CI logs are public. */
function scan(text, place, file) {
  for (const { digits, kind, line } of findPersonalNumbers(text, allowed)) {
    failures++;
    const where = file ? { file, line } : {};
    fail(`unlisted ${LABELS[kind]} ending ${digits.slice(-4)} found${place}`, where);
  }
}

for (const file of repoFiles()) {
  scan(file, " in a file's path");
  const text = readText(file);
  if (text !== null) scan(text, "", file);
}
for (const { place, text } of [...changeTexts(), ...changedFilesByCommit()]) scan(text, ` in ${place}`);
for (const sha of commitsNotInUtc()) {
  failures++;
  const how = "write it again with TZ=UTC set: git rebase --force-rebase --rebase-merges --reset-author-date <base>";
  fail(`the times of commit ${sha.slice(0, 12)} aren't in UTC; ${how}`);
}

finish("privacy scan", failures);
