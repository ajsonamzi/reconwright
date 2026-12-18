// L1: no value that could be a real South African ID number or card number, in files, file
// paths, commit messages or pull request text, unless it is on the reviewed allowlist.
// Spec: docs/specs/SPEC-0001-privacy-scan.md.
import { readFileSync } from "node:fs";
import { changeTexts, fail, finish, readText, repoFiles } from "./lib.mjs";
import { allowlistProblems, findPersonalNumbers } from "./privacy-rules.mjs";

const ALLOWLIST = "gates/privacy/allowlist.json";
const LABELS = { "sa-id": "South African ID number", card: "card number" };

const list = JSON.parse(readFileSync(ALLOWLIST, "utf8"));
let failures = 0;
for (const problem of allowlistProblems(list)) {
  failures++;
  fail(problem, { file: ALLOWLIST });
}
const allowed = new Set((list.values ?? []).map((entry) => entry?.value));

/** Reports unlisted values, showing only the last four digits: CI logs are public. */
function scan(text, describe) {
  for (const { digits, kind, line } of findPersonalNumbers(text)) {
    if (allowed.has(digits)) continue;
    failures++;
    const { place, where } = describe(line);
    fail(`unlisted ${LABELS[kind]} ending ${digits.slice(-4)} found${place}`, where);
  }
}

for (const file of repoFiles()) {
  // The path isn't passed as a location, because that would print the number in full.
  scan(file, () => ({ place: " in a file's path", where: {} }));
  const text = readText(file);
  if (text !== null) scan(text, (line) => ({ place: "", where: { file, line } }));
}
for (const { place, text } of changeTexts()) scan(text, () => ({ place: ` in ${place}`, where: {} }));

finish("privacy scan", failures);
