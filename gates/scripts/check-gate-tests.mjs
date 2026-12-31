// L3: the gates' own rules are tested. Every gates/scripts/<name>-rules.mjs needs a
// <name>-rules.test.mjs beside it, every test file must hold at least one test, every test
// must pass, and none may be skipped or left to do. Node's test runner alone counts an empty
// file as one passing test, and leaves a skipped suite out of its totals.
import { resolve } from "node:path";
import { run } from "node:test";
import { fail, finish, repoFiles } from "./lib.mjs";

const files = repoFiles().filter((file) => file.startsWith("gates/scripts/"));
const rules = files.filter((file) => file.endsWith("-rules.mjs"));
const tests = files.filter((file) => file.endsWith(".test.mjs"));
// How many tests each file must pass. Raise a number when you add tests. It catches a deleted
// test file, a deleted test, and a file that stops early and never reports the rest.
const EXPECTED = {
  "gates/scripts/break-rules.test.mjs": 8,
  "gates/scripts/check-code.test.mjs": 7,
  "gates/scripts/check-dependencies.test.mjs": 5,
  "gates/scripts/check-repository.test.mjs": 5,
  "gates/scripts/check-review-record.test.mjs": 8,
  "gates/scripts/check-text.test.mjs": 18,
  "gates/scripts/code-rules.test.mjs": 12,
  "gates/scripts/dependency-rules.test.mjs": 17,
  "gates/scripts/end-recorder.test.mjs": 4,
  "gates/scripts/gate-test-reporter.test.mjs": 2,
  "gates/scripts/pipeline-rules.test.mjs": 18,
  "gates/scripts/prepare-review.test.mjs": 4,
  "gates/scripts/privacy-rules.test.mjs": 37,
  "gates/scripts/registry.test.mjs": 4,
  "gates/scripts/repository-rules.test.mjs": 17,
  "gates/scripts/review-rules.test.mjs": 15,
  "gates/scripts/run-checks.test.mjs": 5,
  "gates/scripts/run-sabotage.test.mjs": 8,
};
let failures = 0;
const problem = (message, where) => {
  failures++;
  fail(message, where);
};

if (rules.length === 0) problem("no gate rules found in gates/scripts/");
for (const file of rules) {
  if (!tests.includes(file.replace(/\.mjs$/, ".test.mjs"))) {
    problem("this gate rule has no test file beside it", { file });
  }
}

for (const file of Object.keys(EXPECTED)) {
  if (!tests.includes(file)) problem(`the required test file ${file} is missing`);
}

const byPath = new Map(tests.map((file) => [resolve(file), file]));
const passed = new Map(tests.map((file) => [file, 0]));
if (tests.length > 0) {
  for await (const { type, data } of run({ files: [...byPath.keys()] })) {
    if (type !== "test:pass" && type !== "test:fail") continue;
    const file = byPath.get(data.file) ?? data.file;
    const isFileItself = byPath.has(data.name);
    if (type === "test:fail") {
      const cause = data.details?.error?.cause?.message ?? data.details?.error?.message ?? "";
      problem(`gate test failed: "${isFileItself ? file : data.name}"`, { file });
      if (cause) console.log(cause);
    } else if (data.skip !== undefined || data.todo !== undefined) {
      problem(`gate test or suite "${data.name}" is skipped or still to do`, { file });
    } else if (data.expectFailure) {
      problem(`gate test "${data.name}" is marked as expected to fail`, { file });
    } else if (!isFileItself && data.details?.type !== "suite") {
      passed.set(file, (passed.get(file) ?? 0) + 1);
    }
  }
}
for (const [file, count] of passed) {
  console.log(`${file}: ${count} passed`);
  if (count !== EXPECTED[file]) {
    problem(`${count} tests passed, but EXPECTED in check-gate-tests.mjs says ${EXPECTED[file]}`, { file });
  }
}

finish("gate tests", failures);
