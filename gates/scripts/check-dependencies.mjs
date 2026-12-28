// L6 dependency checks: no package with a known vulnerability, and none with a licence outside
// gates/licences/allowed.json (docs/specs/SPEC-0004-dependency-checks.md).
//
// Usage: node gates/scripts/check-dependencies.mjs vulnerabilities|licences <path of osv-scanner>
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import {
  coverageProblems,
  fileProblems,
  licenceProblems,
  LOCKFILE,
  namesDependencies,
  readLockfile,
  scannedPackages,
  vulnerabilityProblems,
} from "./dependency-rules.mjs";
import { fail, finish, repoFiles } from "./lib.mjs";

const [what, scanner] = process.argv.slice(2);
if (!["vulnerabilities", "licences"].includes(what) || !scanner) {
  console.log("usage: node gates/scripts/check-dependencies.mjs vulnerabilities|licences <path of osv-scanner>");
  process.exit(2);
}
const name = `dependency ${what}`;

/** Reports the problems, and ends the check if there are any. */
function stopOn(problems) {
  for (const { message, file, line } of problems) fail(message, { file, line });
  if (problems.length > 0) finish(name, problems.length);
}

const files = repoFiles();
const hasLockfile = files.includes(LOCKFILE);
const unrecorded = files
  .filter((file) => !hasLockfile && basename(file) === "package.json" && namesDependencies(readFileSync(file, "utf8")))
  .map((file) => ({ file, message: `this file names a dependency, but there is no ${LOCKFILE}` }));
stopOn([...fileProblems(files), ...unrecorded]);

if (!hasLockfile) {
  console.log("No lockfile and no dependencies: nothing to check yet.");
  finish(name, 0);
  process.exit();
}

const { packages, problems } = readLockfile(readFileSync(LOCKFILE, "utf8"));
stopOn(problems);

const { allowed } = JSON.parse(readFileSync("gates/licences/allowed.json", "utf8"));
const options = what === "licences" ? [`--licenses=${allowed.join(",")}`] : ["--all-vulns"];
const args = ["scan", "source", "--lockfile", LOCKFILE, "--all-packages", "--format", "json", ...options];
const run = spawnSync(scanner, args, { encoding: "utf8", maxBuffer: 2 ** 30 });

// osv-scanner exits with 0 (nothing found), 1 (something found) or 128 (no packages). Anything
// else means it didn't finish, for example because a service was down.
const finished = run.status === 0 || run.status === 1 || (run.status === 128 && packages.size === 0);
if (!finished) {
  console.log(run.stderr || run.error?.message);
  stopOn([{ message: `osv-scanner didn't finish (exit code ${run.status})` }]);
}

const scanned = run.status === 128 ? [] : scannedPackages(JSON.parse(run.stdout));
const found = what === "licences" ? licenceProblems(scanned, allowed) : vulnerabilityProblems(scanned);
if (what === "vulnerabilities" && run.status === 1 && found.length === 0) {
  found.push({ message: "osv-scanner found something that this check couldn't read" });
}
stopOn([...coverageProblems(packages, scanned), ...found]);
console.log(`${packages.size} packages checked.`);
finish(name, 0);
