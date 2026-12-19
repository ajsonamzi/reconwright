// The sabotage suite: a check counts only once it has been seen to fail.
//
// For each case in gates/sabotage/cases/<id>/ (case.json plus apply.mjs):
//   1. copy the repo's files into a fresh temporary folder;
//   2. run the named check on a clean copy, where it must pass (once per check, because every
//      clean copy is the same);
//   3. run apply.mjs in the case's own copy to break something on purpose;
//   4. run the check there, which must fail, and its output must contain case.expect.
// A case that survives (the check still passes) fails the suite, and so does a real check
// with no case at all. A check that can't start never counts as caught.
// Cases run side by side, each in its own folder, and are reported in the order of their numbers.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir, totalmem } from "node:os";
import { dirname, join } from "node:path";
import { repoFiles, withoutGitVariables } from "./lib.mjs";
import { commandFor, loadChecks, runCheck, toolsDir } from "./registry.mjs";

const root = process.cwd();
const checks = loadChecks(root);
const tools = toolsDir(root);
const casesDir = join(root, "gates", "sabotage", "cases");
const files = repoFiles();
// A standard GitHub runner has four cores and 16 GB. Four at once would fill a smaller PC's memory.
const SIDE_BY_SIDE = totalmem() > 12 * 2 ** 30 ? 4 : 2;

// The copy is checked as files only: no PR text or commit range from the real run.
const env = withoutGitVariables();
delete env.GITHUB_EVENT_PATH;

function freshCopy() {
  const dir = mkdtempSync(join(tmpdir(), "sabotage-"));
  for (const file of files) {
    mkdirSync(join(dir, dirname(file)), { recursive: true });
    copyFileSync(join(root, file), join(dir, file));
  }
  execFileSync("git", ["init", "-q"], { cwd: dir, env });
  execFileSync("git", ["add", "-A"], { cwd: dir, env });
  return dir;
}

const cases = readdirSync(casesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => {
    const dir = join(casesDir, d.name);
    return { dir, ...JSON.parse(readFileSync(join(dir, "case.json"), "utf8")) };
  })
  .sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));

const problems = [];

/** Calls `work` with a function that runs commands in a new copy of the repo, then deletes the copy. */
async function inFreshCopy(work) {
  const dir = freshCopy();
  try {
    return await work((argv) => runCheck(argv, dir, { quiet: true, env }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const cleanRuns = new Map();
/** The check's result on a clean copy. The first case to ask starts it, and the others share it. */
function cleanRun(name, argv) {
  if (!cleanRuns.has(name)) cleanRuns.set(name, inFreshCopy((run) => run(argv)));
  return cleanRuns.get(name);
}

/** Runs one case. `log` is the output to show when the case isn't caught. */
async function tryCase(c, check) {
  const argv = commandFor(c.check, check, tools);
  const clean = await cleanRun(c.check, argv);
  if (clean.status === -1) return { outcome: "check could not start", log: clean.output };
  if (clean.status !== 0) return { outcome: "check fails on the clean copy", log: clean.output };
  return inFreshCopy(async (run) => {
    const applied = await run([process.execPath, join(c.dir, "apply.mjs")]);
    if (applied.status !== 0) return { outcome: "the case's apply.mjs failed", log: applied.output };
    const broken = await run(argv);
    if (broken.status === -1) return { outcome: "check could not start", log: broken.output };
    if (broken.status === 0) return { outcome: "SURVIVED" };
    if (c.expect && !broken.output.includes(c.expect)) {
      return { outcome: `failed, but without "${c.expect}" in its output`, log: broken.output };
    }
    return { outcome: "caught" };
  });
}

const runnable = cases.filter((c) => {
  if (!checks[c.check]) problems.push(`case ${c.id} names an unknown check "${c.check}"`);
  else if (!existsSync(join(c.dir, "apply.mjs"))) problems.push(`case ${c.id} has no apply.mjs`);
  else return true;
  return false;
});

const results = new Array(runnable.length);
const queue = runnable.entries(); // shared, so each case is taken once
async function worker() {
  for (const [i, c] of queue) {
    const check = checks[c.check];
    const { outcome, log } = await tryCase(c, check).catch((error) => ({
      outcome: "the case could not run",
      log: String(error),
    }));
    results[i] = { id: c.id, title: c.title, layer: check.layer, check: c.check, outcome };
    if (log) console.log(log);
    console.log(`${outcome === "caught" ? "caught  " : "PROBLEM "} ${c.id} ${c.title} [${c.check}]: ${outcome}`);
  }
}
await Promise.all(Array.from({ length: SIDE_BY_SIDE }, worker));

// Every real check needs at least one case.
for (const [name, check] of Object.entries(checks)) {
  if (check.kind === "real" && !cases.some((c) => c.check === name)) {
    problems.push(`real check "${name}" has no sabotage case, so it doesn't count yet`);
  }
}

const caught = results.filter((r) => r.outcome === "caught").length;
const failed = results.filter((r) => r.outcome !== "caught");
for (const r of failed) problems.push(`case ${r.id} (${r.check}): ${r.outcome}`);

const summary = [
  `## Sabotage suite: ${caught} of ${results.length} cases caught`,
  "",
  "| Case | Breakage | Layer | Check | Outcome |",
  "| --- | --- | --- | --- | --- |",
  ...results.map((r) => `| ${r.id} | ${r.title} | ${r.layer} | ${r.check} | ${r.outcome} |`),
  ...(problems.length ? ["", "Problems:", ...problems.map((p) => `- ${p}`)] : []),
].join("\n");

console.log(`\n${summary}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
mkdirSync(join(root, "reports"), { recursive: true });
writeFileSync(
  join(root, "reports", "sabotage.json"),
  `${JSON.stringify({ cases: results.length, caught, problems, results }, null, 2)}\n`,
);

process.exit(problems.length === 0 && results.length > 0 ? 0 : 1);
