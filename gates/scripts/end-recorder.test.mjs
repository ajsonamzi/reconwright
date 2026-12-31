// Tests of the notes that the recorder leaves about real programs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const RECORDER = new URL("end-recorder.mjs", import.meta.url).href;

/** The notes that are left after a program with this code. */
function notesOf(code) {
  const dir = mkdtempSync(join(tmpdir(), "ends-"));
  try {
    const notes = join(dir, "notes");
    mkdirSync(notes);
    mkdirSync(join(dir, "gates", "scripts"), { recursive: true });
    const program = join(dir, "gates", "scripts", "a.mjs");
    writeFileSync(program, `import { readdirSync } from "node:fs";\n${code}`);
    // No options from outside: check-gate-breaks.mjs loads a recorder of its own that way.
    const env = { ...process.env, PROGRAM_NOTES: notes, NODE_OPTIONS: "" };
    const { stdout } = spawnSync(process.execPath, [`--import=${RECORDER}`, program], { env, encoding: "utf8" });
    return { stdout, left: readdirSync(notes).map((note) => readFileSync(join(notes, note), "utf8")) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("leaves no note of a program that ends in order", () => {
  const there = "console.log(readdirSync(process.env.PROGRAM_NOTES).length);";
  for (const code of ["", "process.exitCode = 1", "process.exit(2)", "try { throw new Error() } catch {}"]) {
    assert.deepEqual(notesOf(there + code), { stdout: "1\n", left: [] }, code);
  }
});

test("leaves a note of a program that crashes, with its error", () => {
  const ended = (error) => [`gates/scripts/a.mjs ended with the error "${error}"`];
  assert.deepEqual(notesOf('throw new Error("no such file\\nmore")').left, ended("no such file"));
  assert.deepEqual(notesOf("throw null").left, ended("null"));
  assert.deepEqual(notesOf('throw Symbol("x")').left, ended("Symbol(x)"));
  assert.deepEqual(notesOf('await Promise.reject(new TypeError("no"))').left, ended("no"));
});

test("leaves a note of a program that waits for nothing, or is stopped", () => {
  assert.deepEqual(notesOf("await new Promise(() => {})").left, ["gates/scripts/a.mjs ended by waiting for nothing"]);
  assert.deepEqual(notesOf('process.kill(process.pid, "SIGKILL")').left, ["gates/scripts/a.mjs ended without a word"]);
});

test("follows a program, and not its workers", () => {
  // The program runs itself in a worker, and ends while that still works.
  const code = `import { isMainThread, parentPort, Worker } from "node:worker_threads";
    if (isMainThread) new Worker(import.meta.filename).on("message", (text) => { console.log(text); process.exit(); });
    else { parentPort.postMessage("on"); setInterval(() => {}, 1000); }`;
  assert.deepEqual(notesOf(code), { stdout: "on\n", left: [] });
});
