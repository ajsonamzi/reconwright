// Tests of check-dependencies.mjs, with a stand-in for osv-scanner, so they need no network.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { withoutGitVariables } from "./lib.mjs";

const SCRIPT = fileURLToPath(new URL("check-dependencies.mjs", import.meta.url));
const LOCKFILE = `lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n\npackages:\n\n  a@1.0.0:\n    resolution: {integrity: sha512-${"A".repeat(86)}==}\n`;
const EMPTY = "lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n";
const entry = (more) => ({ package: { name: "a", version: "1.0.0" }, licenses: ["MIT"], ...more });

/**
 * Runs the check in a repository with these files. The stand-in is Node itself: called as
 * osv-scanner is, `node scan source ...` runs scan.js, which prints a report and exits.
 */
function check(what, { files = { "pnpm-lock.yaml": LOCKFILE }, packages = [entry()], status = 0, scanner } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "dependencies-"));
  try {
    const report = JSON.stringify({ results: [{ packages }] });
    const standIn = `require("fs").writeFileSync(1, ${JSON.stringify(report)}); console.error(process.argv.slice(2).join(" ")); process.exit(${status});`;
    mkdirSync(join(dir, "gates/licences"), { recursive: true });
    const all = { "scan.js": standIn, "package.json": "{}", "gates/licences/allowed.json": '{ "allowed": ["MIT", "ISC"], "exceptions": { "a": ["X-1"] } }', ...files };
    for (const [file, text] of Object.entries(all)) writeFileSync(join(dir, file), text);
    const env = withoutGitVariables();
    delete env.GITHUB_ACTIONS;
    execFileSync("git", ["init", "-q"], { cwd: dir, env });
    const run = spawnSync(process.execPath, [SCRIPT, what, scanner ?? process.execPath], { cwd: dir, env, encoding: "utf8" });
    return { status: run.status, output: run.stdout };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const passes = (what, setup) => {
  const { status, output } = check(what, setup);
  assert.equal(status, 0, output);
  return output;
};
const fails = (what, setup, reason) => {
  const { status, output } = check(what, setup);
  assert.equal(status, 1, output);
  assert.match(output, reason);
  return output;
};

test("passes when nothing is wrong", () => {
  for (const what of ["vulnerabilities", "licences"]) {
    assert.match(passes(what), /1 packages checked/);
    const files = { "pnpm-lock.yaml": LOCKFILE, "package.json": '{ "dependencies": { "a": "1.0.0" } }' };
    assert.match(passes(what, { files }), /1 packages checked/);
    assert.match(passes(what, { files: {} }), /nothing to check yet/);
    assert.match(passes(what, { files: { "pnpm-lock.yaml": EMPTY }, packages: [], status: 128 }), /0 packages checked/);
  }
});

test("fails before the scan on a file or a package that would get past it", () => {
  for (const what of ["vulnerabilities", "licences"]) {
    fails(what, { files: { "yarn.lock": "" } }, /the only lockfile is/);
    fails(what, { files: { "package.json": '{ "dependencies": { "a": "1" } }' } }, /package\.json: "dependencies" can name a package/);
    const outside = LOCKFILE.replace("  .: {}\n", "  .: {}\n\n  ../other: {}\n");
    fails(what, { files: { "pnpm-lock.yaml": outside } }, /the project \.\.\/other has no package\.json/);
    fails(what, { files: { "pnpm-lock.yaml": LOCKFILE.replace("sha512", "sha1") } }, /must come from the npm registry/);
  }
});

test("fails when osv-scanner doesn't finish", () => {
  for (const what of ["vulnerabilities", "licences"]) {
    const output = fails(what, { status: 127 }, /osv-scanner didn't finish \(exit code 127\)/);
    const option = what === "licences" ? "--licenses=MIT,ISC" : "--all-vulns";
    assert.ok(output.includes(`source --lockfile pnpm-lock.yaml --all-packages --format json ${option}\n`), output);
    fails(what, { status: 128 }, /didn't finish \(exit code 128\)/);
    fails(what, { scanner: "./no-such-scanner" }, /didn't finish \(exit code null\)/);
  }
});

test("fails when a package wasn't scanned", () => {
  for (const what of ["vulnerabilities", "licences"]) fails(what, { packages: [] }, /a@1\.0\.0 is in the lockfile but/);
});

test("each check reports its own findings", () => {
  const vulnerable = { packages: [entry({ vulnerabilities: [{ id: "GHSA-1" }] })], status: 1 };
  assert.doesNotMatch(fails("vulnerabilities", vulnerable, /osv\.dev\/GHSA-1/), /couldn't read/);
  passes("licences", vulnerable);
  const copyleft = { packages: [entry({ licenses: ["GPL-3.0-only"] })] };
  fails("licences", copyleft, /GPL-3\.0-only/);
  passes("vulnerabilities", copyleft);
  passes("licences", { packages: [entry({ licenses: ["X-1"] })], status: 1 });
  fails("vulnerabilities", { status: 1 }, /found something that this check couldn't read/);
});
