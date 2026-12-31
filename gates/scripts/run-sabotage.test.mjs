// Tests of the sabotage suite itself: it must fail on every kind of bad case, whatever order
// the cases finish in. Each test builds a small repository and runs the real suite there.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

/** Runs the suite on the given checks and cases. Each case is { id, check, expect, apply, setup }. */
function suite(checks, cases, args = ["--at-once", "2"], setups = {}, prepare = () => {}) {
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
    for (const { id, check = "flag", expect = "flag is bad", apply = BREAK_IT, setup } of cases) {
      const folder = `gates/sabotage/cases/${id}`;
      write(`${folder}/case.json`, JSON.stringify({ id, title: `Case ${id}`, check, expect, setup }));
      if (apply !== null) write(`${folder}/apply.mjs`, apply);
    }
    for (const [name, text] of Object.entries(setups)) write(`gates/sabotage/${name}`, text);
    execFileSync("git", ["init", "-q"], { cwd: dir, env });
    prepare(dir, write, env);
    const { status, stdout } = spawnSync(process.execPath, [SUITE, ...args], { cwd: dir, env, encoding: "utf8" });
    const file = join(dir, "reports/sabotage.json");
    const report = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { results: [] };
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
    red: { ...FLAG, run: ["{node}", "-e", "console.log('always red'); process.exit(1)"] },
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
    { id: "11", check: "red" },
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
    "11: check fails on the clean copy",
  ]);
  assert.deepEqual(report.problems.slice(0, 3), [
    'case 7 names an unknown check "unknown"',
    "case 8 has no apply.mjs",
    'real check "uncovered" has no sabotage case, so it doesn\'t count yet',
  ]);
  assert.equal(report.problems.length, 11);
  assert.match(stdout, /1 of 9 cases caught/);
  assert.equal(stdout.split("always red").length, 2, "a failed clean run is shown once");
  assert.equal(status, 1);
});

test("reports a case whose copy can't be made, and leaves nothing of it behind", () => {
  const home = mkdtempSync(join(tmpdir(), "home-"));
  const temporary = join(home, "temporary");
  mkdirSync(temporary);
  // Git refuses to start a repository with this setting.
  writeFileSync(join(home, ".gitconfig"), "[init]\n\tdefaultBranch = not..a..name\n");
  const variables = { HOME: home, USERPROFILE: home, TMPDIR: temporary, TEMP: temporary, TMP: temporary };
  try {
    const prepare = (dir, write, env) => Object.assign(env, variables);
    const { status, stdout, outcomes } = suite({ flag: FLAG }, [{ id: "1" }, { id: "2" }], undefined, {}, prepare);
    assert.deepEqual([status, outcomes], [1, ["1: the case could not run", "2: the case could not run"]]);
    assert.match(stdout, /git init failed/);
    assert.deepEqual(readdirSync(temporary), []);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("fails when only a surviving case is wrong", () => {
  const { status, report } = suite({ flag: FLAG }, [{ id: "1" }, { id: "2", apply: "" }]);
  assert.deepEqual(report.problems, ["case 2 (flag): SURVIVED"]);
  assert.equal(status, 1);
});

test("runs a case's setup in both copies, for that case only", () => {
  const setups = {
    "good.mjs": 'import { writeFileSync } from "node:fs";\nwriteFileSync("extra.txt", "");\n',
    "bad.mjs": BREAK_IT,
    "stops.mjs": "process.exit(1);",
  };
  const needsExtra = `import { existsSync } from "node:fs";\nif (!existsSync("extra.txt")) process.exit(1);\n${BREAK_IT}`;
  const cases = [
    { id: "1", setup: "good.mjs", apply: needsExtra },
    { id: "2", setup: "good.mjs", apply: "" },
    { id: "3", setup: "bad.mjs", apply: "" },
    { id: "4", setup: "stops.mjs" },
    { id: "5", apply: needsExtra },
    { id: "6" },
  ];
  assert.deepEqual(suite({ flag: FLAG }, cases, undefined, setups).outcomes, [
    "1: caught",
    "2: SURVIVED",
    "3: check fails on the clean copy",
    "4: the case could not run",
    "5: the case's apply.mjs failed",
    "6: caught",
  ]);
});

test("gives each copy the installed packages, with this repository's own from the copy", () => {
  const prepare = (dir, write) => {
    write(".gitignore", "node_modules\n");
    for (const file of ["package.json", "packages/one/package.json", "packages/two/package.json"]) write(file, "{}");
    write("packages/one/flag.txt", "good");
    write("node_modules/.store/tool/tool.txt", "");
    write("packages/two/node_modules/plain/plain.txt", "");
    mkdirSync(join(dir, "packages/two/node_modules/@ours"));
    const link = (to, at) => symlinkSync(join(dir, to), join(dir, at), "junction");
    link("node_modules/.store/tool", "node_modules/tool");
    link("node_modules/.store/tool", "packages/two/node_modules/tool");
    link("packages/one", "packages/two/node_modules/@ours/one");
    // The check fails when a package is missing, or when it reads a flag that is bad.
    write("check.mjs", `import { existsSync, readFileSync } from "node:fs";
const flag = "packages/two/node_modules/@ours/one/flag.txt";
const files = ["node_modules/tool/tool.txt", "packages/two/node_modules/tool/tool.txt", "packages/two/node_modules/plain/plain.txt", flag];
const missing = files.filter((file) => !existsSync(file));
if (missing.length > 0) console.log("missing: " + missing);
else if (readFileSync(flag, "utf8") === "bad") console.log("the flag is bad");
else process.exit();
process.exit(1);`);
  };
  const cases = [{ id: "1", apply: BREAK_IT.replace("flag.txt", "packages/one/flag.txt") }, { id: "2", apply: "" }];
  assert.deepEqual(suite({ flag: FLAG }, cases, ["--at-once", "1"], {}, prepare).outcomes, ["1: caught", "2: SURVIVED"]);
});

test("picks a number of cases at once by itself, and refuses a bad one", () => {
  assert.equal(suite({ flag: FLAG }, [{ id: "1" }], []).status, 0);
  for (const bad of ["0", "1.5", "many"]) {
    const { status, stdout, outcomes } = suite({ flag: FLAG }, [{ id: "1" }], ["--at-once", bad]);
    assert.match(stdout, /--at-once needs a whole number/);
    assert.deepEqual([status, outcomes], [1, []]);
  }
  const other = suite({ flag: FLAG }, [{ id: "1" }], ["--all-at-once"]);
  assert.match(other.stdout, /the only option is --at-once/);
  assert.deepEqual([other.status, other.outcomes], [1, []]);
});

test("runs cases side by side", () => {
  // Each case waits until the other has started, so one after the other would never finish.
  const meeting = mkdtempSync(join(tmpdir(), "meeting-"));
  const meet = (me, other) => `import { existsSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
const at = (name) => ${JSON.stringify(meeting)} + "/" + name;
writeFileSync(at("${me}"), "");
for (let tries = 0; !existsSync(at("${other}")); tries++) {
  if (tries === 300) process.exit(1); // the other case never started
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
