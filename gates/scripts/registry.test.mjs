// Tests of how a check is started and stopped.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runCheck } from "./registry.mjs";

// Not in this folder: Windows can't delete a copy of it while a program that was left behind is in it. And
// no options from outside: check-gate-breaks.mjs would take a program that is stopped for one that crashed.
const env = { ...process.env, NODE_OPTIONS: "" };
const node = (code, options) => runCheck([process.execPath, "-e", code], tmpdir(), { quiet: true, env, ...options });

test("gives a program's exit code and all it prints", async () => {
  const { status, output } = await node('console.log("out"); console.error("err"); process.exitCode = 3', { timeLimit: 60_000 });
  assert.equal(status, 3);
  assert.equal(output, "out\nerr\n");
});

test("stops a program that takes too long, and the ones it started", async () => {
  // The first waits for the second, which never ends and would keep the output open.
  const forever = 'console.log("busy"); for (;;);';
  const code = `require("child_process").spawnSync(process.execPath, ["-e", ${JSON.stringify(forever)}], { stdio: "inherit", timeout: 40_000 })`;
  const start = performance.now();
  const { status, output } = await node(code, { timeLimit: 10_000 });
  assert.deepEqual([status, output], [-1, "busy\n"]);
  assert.ok(performance.now() - start < 35_000, "it wasn't stopped in time");
});

test("leaves no program with a time limit behind when it ends itself", async () => {
  // The innermost program holds the output open for as long as it runs. Windows ends the others by itself,
  // but not one that is detached.
  const dir = mkdtempSync(join(tmpdir(), "registry-"));
  const sign = JSON.stringify(join(dir, "on"));
  const inmost = `const fs = require("fs"); fs.writeSync(1, "on\\n"); fs.writeFileSync(${sign}, "");
    setTimeout(() => console.log("left behind"), 20_000)`;
  const options = '{ stdio: "inherit", detached: process.platform === "win32" }';
  const inside = `require("child_process").spawn(process.execPath, ["-e", ${JSON.stringify(inmost)}], ${options})`;
  const code = `import(${JSON.stringify(new URL("registry.mjs", import.meta.url).href)}).then(({ runCheck }) => {
    runCheck([process.execPath, "-e", ${JSON.stringify(inside)}], ".", { timeLimit: 60_000 });
    setInterval(() => { if (require("fs").existsSync(${sign})) throw new Error("gone wrong") }, 100);
  })`;
  const { output } = await node(code);
  rmSync(dir, { recursive: true, force: true });
  assert.match(output, /^on\n/);
  assert.match(output, /gone wrong/);
  assert.doesNotMatch(output, /left behind/);
});

test("doesn't wait for a program that has left the group", async () => {
  const code = `require("child_process").spawn(process.execPath, ["-e", "console.log(1); setTimeout(() => {}, 40_000)"], { stdio: "inherit", detached: true }).unref()`;
  const start = performance.now();
  const { status, output } = await node(code, { timeLimit: 10_000 });
  assert.deepEqual([status, output], [-1, "1\n"]);
  assert.ok(performance.now() - start < 35_000, "it waited for the other program");
});
