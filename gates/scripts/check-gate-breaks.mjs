// L3: every test of the gates is seen to fail (docs/specs/SPEC-0008-gate-breaks.md). Each list in
// gates/breaks/ breaks the gates on purpose, one change at a time, and names the tests that must fail.
//
//   node gates/scripts/check-gate-breaks.mjs                 as many at once as the machine can take
//   node gates/scripts/check-gate-breaks.mjs --at-once 2     two at once
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inShort, isTest, listOf, listProblems, nameProblems, resultProblems } from "./break-rules.mjs";
import { copyRepository, fail, finish, programsAtOnce, repoFiles, stop, withoutGitVariables } from "./lib.mjs";
import { runCheck } from "./registry.mjs";

const NAME = "gate breaks";
const TIME_LIMIT = 180_000; // milliseconds for one test file, because a break can make code run without end
const REPORTER = new URL("gate-test-reporter.mjs", import.meta.url).href;
const RECORDER = new URL("end-recorder.mjs", import.meta.url).href;

/** Reports the problems, and ends the check if there are any. */
function stopOn(problems) {
  for (const { message, file } of problems) fail(message, { file });
  if (problems.length > 0) finish(NAME, problems.length);
}

/**
 * Runs a test file in a copy of the repository, or only the tests with these names.
 * @returns {Promise<{ tests: { name: string, result: "passed" | "failed" | "threw", reason: string }[],
 *   crashes: string[], stopped?: string }>} crashes are the Node programs that didn't end in order, and
 *   stopped says why there are no results
 */
async function results(dir, test, names = []) {
  const report = join(dir, ".git", "test-results");
  const notes = join(dir, ".git", "program-notes");
  for (const old of [report, notes]) rmSync(old, { recursive: true, force: true });
  mkdirSync(notes);
  const env = { ...withoutGitVariables(), PROGRAM_NOTES: notes, NODE_OPTIONS: `--import=${RECORDER}` };
  delete env.GITHUB_EVENT_PATH;
  const only = names.map((name) => `--test-name-pattern=^${RegExp.escape(name)}$`);
  // The results go to a file, because a test can print anything.
  const reporter = [`--test-reporter=${REPORTER}`, `--test-reporter-destination=${report}`];
  const argv = [process.execPath, "--test", "--test-isolation=none", ...reporter, ...only, test];
  const { status, output, late } = await runCheck(argv, dir, { quiet: true, env, timeLimit: TIME_LIMIT });
  const crashes = readdirSync(notes).map((note) => readFileSync(join(notes, note), "utf8"));
  if (late) return { tests: [], crashes, stopped: `were stopped after ${TIME_LIMIT / 60_000} minutes` };
  const text = existsSync(report) ? readFileSync(report, "utf8") : "";
  if (status === -1 || !text) return { tests: [], crashes, stopped: `gave no results: ${output.slice(-500)}` };
  return { tests: text.split("\n").slice(0, -1).map((line) => JSON.parse(line)), crashes };
}

/** A list of breaks. Node's own error would print some of it to the public log. */
function readList(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return stopOn([{ file, message: "this file can't be read as JSON" }]);
  }
}

const atOnce = programsAtOnce();
const files = repoFiles();
const tests = files.filter(isTest);
const lists = new Map(files.filter((file) => file.startsWith("gates/breaks/")).map((file) => [file, readList(file)]));
stopOn(listProblems(files, lists, (file) => readFileSync(file, "utf8")));

const copies = new Set();
// Ctrl+C, or an error in this check, ends it without the "finally" below. By now registry.mjs has stopped
// the programs in the copies.
process.on("exit", () => {
  for (const dir of copies) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    } catch {
      // Windows can still hold a file. The others must go all the same.
    }
  }
});

/** Does the work for each item, a few side by side, each in the copy of the repository it is given. */
async function inCopies(items, work) {
  const queue = items.values(); // shared, so each item is taken once
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      const dir = mkdtempSync(join(tmpdir(), "gate-breaks-"));
      copies.add(dir);
      try {
        try {
          copyRepository(files, dir);
        } catch (error) {
          stop(`the repository can't be copied: ${error.message}`);
        }
        for (const item of queue) await work(item, dir);
      } finally {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
        copies.delete(dir);
      }
    }),
  );
}

// First without a break: every test must pass, every program must end in order, and the lists must name
// each test.
const problems = [];
await inCopies(tests, async (test, dir) => {
  const found = await results(dir, test);
  if (found.stopped) return problems.push({ file: test, message: `its tests ${found.stopped} (without any break)` });
  for (const { name, result, reason } of found.tests) {
    if (result !== "passed") problems.push({ file: test, message: `the test "${name}" fails without any break: ${reason}` });
  }
  if (found.crashes.length > 0) problems.push({ file: test, message: `a program that its tests start crashes without any break: ${found.crashes[0]}` });
  // A file that can't be loaded has no names to compare.
  if (found.tests.some(({ result }) => result !== "passed")) return;
  const names = found.tests.map(({ name }) => name);
  problems.push(...nameProblems(listOf(test), lists.get(listOf(test)), names));
});
stopOn(problems);

const breaks = tests.flatMap((test) => lists.get(listOf(test)).map((one) => ({ test, one })));
await inCopies(breaks, async ({ test, one }, dir) => {
  const path = join(dir, one.file);
  const before = readFileSync(path, "utf8");
  writeFileSync(path, before.replace(one.find, () => one.put));
  const found = await results(dir, test, one.fails);
  writeFileSync(path, before);
  if (found.stopped) return problems.push({ file: listOf(test), message: `after ${inShort(one)}, the tests ${found.stopped}` });
  problems.push(...resultProblems(listOf(test), one, new Map(found.tests.map(({ name, result }) => [name, result])), found.crashes));
});
stopOn(problems);
console.log(`${breaks.length} breaks, and every test failed for at least one.`);
finish(NAME, 0);
