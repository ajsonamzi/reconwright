// Tests of the sabotage suite itself: it must fail on every kind of bad case, whatever order
// the cases finish in. Each test builds a small repository and runs the real suite there.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { withoutGitVariables } from "./lib.mjs";

const SUITE = resolve("gates/scripts/run-sabotage.mjs");
const BREAK_IT = 'import { writeFileSync } from "node:fs";\nwriteFileSync("flag.txt", "bad");\n';
const FLAG = { layer: "L0", kind: "real", run: ["{node}", "check.mjs"] };
const CHECK = `import { readFileSync } from "node:fs";
if (readFileSync("flag.txt", "utf8") === "bad") {
  console.log("the flag is bad");
  process.exit(1);
}
`;

/** Runs the suite on the given checks and cases. Each case is { id, check, expect, apply }. */
function suite(checks, cases) {
  const dir = mkdtempSync(join(tmpdir(), "suite-"));
  const env = withoutGitVariables();
  delete env.GITHUB_STEP_SUMMARY;
  const write = (file, text) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  try {
    write("check.mjs", CHECK);
    write("flag.txt", "good");
    write("gates/checks.json", JSON.stringify({ checks }));
    for (const { id, check = "flag", expect = "flag is bad", apply = BREAK_IT } of cases) {
      const folder = `gates/sabotage/cases/${id}`;
      write(`${folder}/case.json`, JSON.stringify({ id, title: `Case ${id}`, check, expect }));
      if (apply !== null) write(`${folder}/apply.mjs`, apply);
    }
    execFileSync("git", ["init", "-q"], { cwd: dir, env });
    const { status, stdout } = spawnSync(process.execPath, [SUITE], { cwd: dir, env, encoding: "utf8" });
    const report = JSON.parse(readFileSync(join(dir, "reports/sabotage.json"), "utf8"));
    return { status, stdout, report, outcomes: report.results.map((r) => `${r.id}: ${r.outcome}`) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("passes when every case is caught, and reports them in number order", () => {
  const { status, report, outcomes } = suite({ flag: FLAG }, [{ id: "10" }, { id: "2" }, { id: "1" }]);
  assert.deepEqual(outcomes, ["1: caught", "2: caught", "10: caught"]);
  assert.deepEqual(report.problems, []);
  assert.equal(status, 0);
});

test("fails on every kind of bad case, and still tries the others", () => {
  const checks = {
    flag: FLAG,
    absent: { ...FLAG, run: ["no-such-program"] },
    refused: { ...FLAG, run: ["{node}", "\0"] }, // Node throws on this one
    red: { ...FLAG, run: ["{node}", "-e", "process.exit(1)"] },
    empty: { ...FLAG, run: [] },
    uncovered: FLAG,
  };
  const { status, stdout, report, outcomes } = suite(checks, [
    { id: "1", apply: "" },
    { id: "2", apply: "process.exit(1);" },
    { id: "3", expect: "something else" },
    { id: "4", check: "absent" },
    { id: "5", check: "red" },
    { id: "6", check: "empty" },
    { id: "7", check: "unknown" },
    { id: "8", apply: null },
    { id: "9" },
    { id: "10", check: "refused" },
  ]);
  assert.deepEqual(outcomes, [
    "1: SURVIVED",
    "2: the case's apply.mjs failed",
    '3: failed, but without "something else" in its output',
    "4: check could not start",
    "5: check fails on the clean copy",
    "6: the case could not run",
    "9: caught",
    "10: check could not start",
  ]);
  assert.deepEqual(report.problems.slice(0, 3), [
    'case 7 names an unknown check "unknown"',
    "case 8 has no apply.mjs",
    'real check "uncovered" has no sabotage case, so it doesn\'t count yet',
  ]);
  assert.equal(report.problems.length, 10);
  assert.match(stdout, /1 of 8 cases caught/);
  assert.equal(status, 1);
});

test("fails when only a surviving case is wrong", () => {
  const { status, report } = suite({ flag: FLAG }, [{ id: "1" }, { id: "2", apply: "" }]);
  assert.deepEqual(report.problems, ["case 2 (flag): SURVIVED"]);
  assert.equal(status, 1);
});

test("runs cases side by side", () => {
  // Each case waits until the other has started, so one after the other would never finish.
  const meeting = mkdtempSync(join(tmpdir(), "meeting-"));
  const meet = (me, other) => `import { existsSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
const at = (name) => ${JSON.stringify(meeting)} + "/" + name;
writeFileSync(at("${me}"), "");
for (let tries = 0; !existsSync(at("${other}")); tries++) {
  if (tries === 300) throw new Error("the other case never started");
  await wait(100);
}
${BREAK_IT.split("\n").slice(1).join("\n")}`;
  try {
    const cases = [{ id: "1", apply: meet("a", "b") }, { id: "2", apply: meet("b", "a") }];
    assert.deepEqual(suite({ flag: FLAG }, cases).outcomes, ["1: caught", "2: caught"]);
  } finally {
    rmSync(meeting, { recursive: true, force: true });
  }
});
