// Tests of the script that runs the checks. Its exit code is what turns a failed check into a red job.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const real = (layer, script) => ({ layer, kind: "real", run: ["{node}", "-e", script] });
const GOOD = real("L1", "console.log('good ran')");
const LATE = real("L2", "console.log('late ran')");
const BAD = real("L2", "process.exit(3)");
const GONE = { layer: "L3", kind: "real", run: ["{tools}/no-such-tool"] };

/** Runs the script in a folder that holds only this register, and returns its exit code and output. */
async function runChecks(checks, ...args) {
  const dir = mkdtempSync(join(tmpdir(), "run-checks-"));
  try {
    mkdirSync(join(dir, "gates"));
    writeFileSync(join(dir, "gates/checks.json"), JSON.stringify({ checks }));
    return await new Promise((done) => {
      execFile(process.execPath, [resolve("gates/scripts/run-checks.mjs"), ...args], { cwd: dir }, (error, out, err) =>
        done({ code: error ? error.code : 0, output: out + err }),
      );
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("passes when every check passes", async () => {
  const { code, output } = await runChecks({ good: GOOD, late: LATE });
  assert.equal(code, 0, output);
  assert.match(output, /good ran[^]*late ran[^]*Summary\n +pass +L1 +good \(real\)\n +pass +L2 +late \(real\)\n$/);
});

test("fails when one check fails, and still runs the ones after it", async () => {
  const { code, output } = await runChecks({ good: GOOD, bad: BAD, late: LATE });
  assert.equal(code, 1);
  assert.match(output, /late ran[^]* pass +L1 +good [^]* FAIL +L2 +bad [^]* pass +L2 +late /);
});

test("fails when a check can't start or has no command, and still runs the ones after it", async () => {
  const { code, output } = await runChecks({ gone: GONE, empty: { layer: "L3", kind: "real" }, good: GOOD });
  assert.equal(code, 1);
  assert.match(output, /could not start: [^]*could not start: check "empty" has no command\n[^]*good ran/);
  assert.match(output, / FAIL +L3 +gone [^]* FAIL +L3 +empty [^]* pass +L1 +good /);
});

test("runs all of one layer, or the checks that are named, and no other", async () => {
  const checks = { good: GOOD, bad: BAD, late: LATE };
  const layer = await runChecks(checks, "--layer", "L2");
  assert.equal(layer.code, 1);
  assert.match(layer.output, /Summary\n +FAIL +L2 +bad .*\n +pass +L2 +late .*\n$/);
  assert.deepEqual(await runChecks(checks, "--", "--layer", "L2"), layer); // as pnpm passes them on
  const named = await runChecks(checks, "good", "late");
  assert.equal(named.code, 0);
  assert.match(named.output, /Summary\n +pass +L1 +good .*\n +pass +L2 +late .*\n$/);
});

test("refuses a layer or a check that isn't registered, and the two together, and runs nothing", async () => {
  const refused = [
    [["--layer", "L9"], "No checks registered for: --layer L9"],
    [["--layer"], "No checks registered for: --layer"],
    [["good", "other", "toString"], "Unknown check(s): other, toString"],
    [["good", "--layer", "L1"], "Unknown check(s): --layer, L1"],
    [["--layer", "L1", "good"], "Unknown check(s): --layer, L1"],
  ];
  for (const [args, message] of refused) {
    assert.deepEqual(await runChecks({ good: GOOD }, ...args), { code: 1, output: `${message}\n` });
  }
  assert.deepEqual(await runChecks({}), { code: 1, output: "No checks registered for: anything\n" });
});
