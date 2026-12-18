// The sabotage suite: a check counts only once it has been seen to fail.
//
// For each case in gates/sabotage/cases/<id>/ (case.json plus apply.mjs):
//   1. copy the repo's files into a fresh temporary folder;
//   2. run the named check there, which must pass on the clean copy;
//   3. run apply.mjs there to break something on purpose;
//   4. run the check again, which must fail, and its output must contain case.expect.
// A case that survives (the check still passes) fails the suite, and so does a real check
// with no case at all. A check that can't start never counts as caught.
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
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { repoFiles } from "./lib.mjs";
import { commandFor, loadChecks, runCheck, toolsDir } from "./registry.mjs";

const root = process.cwd();
const checks = loadChecks(root);
const tools = toolsDir(root);
const casesDir = join(root, "gates", "sabotage", "cases");
const files = repoFiles();

// The copy is checked as files only: no PR text or commit range from the real run.
const env = { ...process.env };
for (const key of ["PR_TITLE", "PR_BODY", "BASE_SHA", "HEAD_SHA"]) delete env[key];

function freshCopy() {
  const dir = mkdtempSync(join(tmpdir(), "sabotage-"));
  for (const file of files) {
    mkdirSync(join(dir, dirname(file)), { recursive: true });
    copyFileSync(join(root, file), join(dir, file));
  }
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  return dir;
}

const cases = readdirSync(casesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => {
    const dir = join(casesDir, d.name);
    return { dir, ...JSON.parse(readFileSync(join(dir, "case.json"), "utf8")) };
  })
  .sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));

const results = [];
const problems = [];

for (const c of cases) {
  const check = checks[c.check];
  if (!check) {
    problems.push(`case ${c.id} names an unknown check "${c.check}"`);
    continue;
  }
  if (!existsSync(join(c.dir, "apply.mjs"))) {
    problems.push(`case ${c.id} has no apply.mjs`);
    continue;
  }
  const argv = commandFor(c.check, check, tools);
  const dir = freshCopy();
  let outcome;
  try {
    const clean = runCheck(argv, dir, { quiet: true, env });
    if (clean.status !== 0) {
      outcome = clean.status === -1 ? "check could not start" : "check fails on the clean copy";
      console.log(clean.output);
    } else {
      const applied = runCheck([process.execPath, join(c.dir, "apply.mjs")], dir, { quiet: true, env });
      const broken = applied.status === 0 ? runCheck(argv, dir, { quiet: true, env }) : null;
      if (!broken) {
        outcome = "the case's apply.mjs failed";
        console.log(applied.output);
      } else if (broken.status === -1) outcome = "check could not start";
      else if (broken.status === 0) outcome = "SURVIVED";
      else if (c.expect && !broken.output.includes(c.expect)) {
        outcome = `failed, but without "${c.expect}" in its output`;
        console.log(broken.output);
      } else outcome = "caught";
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  results.push({ id: c.id, title: c.title, layer: check.layer, check: c.check, outcome });
  console.log(`${outcome === "caught" ? "caught  " : "PROBLEM "} ${c.id} ${c.title} [${c.check}]: ${outcome}`);
}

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
