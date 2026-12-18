// L3: the gates' own rules are tested. Every gates/scripts/<name>-rules.mjs needs a
// <name>-rules.test.mjs beside it, every test must pass, and none may be skipped. Node's
// test runner alone would pass with no test files at all.
import { spawnSync } from "node:child_process";
import { fail, finish, repoFiles } from "./lib.mjs";

const files = repoFiles().filter((file) => file.startsWith("gates/scripts/"));
const rules = files.filter((file) => file.endsWith("-rules.mjs"));
const tests = files.filter((file) => file.endsWith(".test.mjs"));
let failures = 0;

if (rules.length === 0) {
  failures++;
  fail("no gate rules found in gates/scripts/");
}
for (const file of rules) {
  if (!tests.includes(file.replace(/\.mjs$/, ".test.mjs"))) {
    failures++;
    fail("this gate rule has no test file beside it", { file });
  }
}

if (tests.length > 0) {
  const run = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...tests], {
    encoding: "utf8",
  });
  const count = (label) => Number(run.stdout.match(new RegExp(`^# ${label} (\\d+)$`, "m"))?.[1] ?? NaN);
  if (run.status !== 0) {
    failures++;
    console.log(run.stdout);
    fail("a gate rule's test failed");
  }
  if (!(count("tests") > 0)) {
    failures++;
    fail("no gate tests ran");
  }
  if (count("skipped") !== 0 || count("todo") !== 0) {
    failures++;
    fail("a gate test is skipped or marked as still to do");
  }
  console.log(`${count("pass")} of ${count("tests")} gate tests passed.`);
}

finish("gate tests", failures);
