// Tests of the dependency checks' rules (docs/specs/SPEC-0004-dependency-checks.md).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  coverageProblems,
  fileProblems,
  licenceProblems,
  namesDependencies,
  readLockfile,
  scannedPackages,
  vulnerabilityProblems,
} from "./dependency-rules.mjs";

const HASH = `sha512-${"A".repeat(86)}==`;
const RESOLUTION = `    resolution: {integrity: ${HASH}}`;
const lockfile = (...lines) => ["lockfileVersion: '9.0'", "", "packages:", "", ...lines, "", "snapshots:", "", "  a@1.0.0: {}", ""].join("\n");
const UNREADABLE = "a package needs a plain name, an exact version and only the fields pnpm writes";
const messages = (found) => found.map(({ message }) => message);
const pkg = (id, more) => ({ id, licences: ["MIT"], vulnerabilities: [], ...more });

test("allows only the one lockfile and no scanner settings", () => {
  assert.deepEqual(fileProblems(["pnpm-lock.yaml", "package.json", "pnpm-workspace.yaml", "docs/yarn.md"]), []);
  const refused = [
    "packages/core/pnpm-lock.yaml", "package-lock.json", "apps/cli/npm-shrinkwrap.json", "yarn.lock", "bun.lock",
    "bun.lockb", "Yarn.lock", "PNPM-lock.yaml", "pnpm-lock.feature-1.yaml", "pnpm-lock.a.b.yaml",
    "osv-scanner.toml", "packages/core/OSV-Scanner.toml",
  ];
  assert.deepEqual(fileProblems(refused).map(({ file }) => file), refused);
});

test("refuses other files that can name a dependency", () => {
  const manifests = ["packages/core/package.yaml", "package.json5"];
  assert.deepEqual(fileProblems(["pnpm-lock.yaml", ...manifests]).map(({ file }) => file), manifests);
  assert.deepEqual(messages(fileProblems(["pnpm-workspace.yaml"])), [
    "this file can name dependencies, but there is no pnpm-lock.yaml",
  ]);
});

test("sees a dependency of any kind in a package.json", () => {
  for (const key of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    assert.equal(namesDependencies(JSON.stringify({ [key]: { a: "1.0.0" } })), true, key);
    assert.equal(namesDependencies(JSON.stringify({ [key]: {} })), false, key);
  }
  for (const key of ["bundleDependencies", "bundledDependencies"]) {
    assert.equal(namesDependencies(JSON.stringify({ [key]: ["a"] })), true, key);
    assert.equal(namesDependencies(JSON.stringify({ [key]: true })), true, key);
    assert.equal(namesDependencies(JSON.stringify({ [key]: false })), false, key);
  }
  assert.equal(namesDependencies('{ "name": "a" }'), false);
});

test("reads every package in every document of a lockfile", () => {
  const first = lockfile("  '@pnpm/exe.linux-x64@12.29.0':", RESOLUTION, "    cpu: [x64]");
  const second = lockfile("  a@1.0.0:", RESOLUTION, "    engines: {node: '>=8'}", "", "  b.c@2.0.0-rc.1:", RESOLUTION);
  const both = `---\n${first}---\n${second}`;
  for (const text of [both, both.replaceAll("\n", "\r\n")]) {
    const { packages, problems } = readLockfile(text);
    assert.deepEqual(problems, []);
    assert.deepEqual([...packages], ["@pnpm/exe.linux-x64@12.29.0", "a@1.0.0", "b.c@2.0.0-rc.1"]);
  }
  assert.deepEqual(readLockfile("lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n"), { packages: new Set(), problems: [] });
});

test("refuses a top-level line that pnpm doesn't write", () => {
  const spellings = [
    "packages: # x", "packages: ", '"packages":', "'packages':", "packages : ", "packages: &a", "packages: {}", "? packages",
    "# packages:", "...", "time:", "lockfile: {format: v13}", "lockfileVersion: '6.0'", "lockfileVersion: 9.0",
  ];
  for (const line of spellings) {
    const { problems } = readLockfile(`lockfileVersion: '9.0'\n${line}\n  a@file:vendor:\n`);
    assert.deepEqual(problems.map((p) => p.line), [2], line);
  }
  for (const text of ["", "settings:\n"]) {
    assert.deepEqual(messages(readLockfile(text).problems), ["this isn't a version 9.0 lockfile"]);
  }
});

test("refuses a package that doesn't come from the registry", () => {
  const sources = [
    `{integrity: ${HASH}, tarball: https://example.com/a.tgz}`,
    `{gitHosted: true, integrity: ${HASH}, tarball: https://codeload.github.com/a/b/tar.gz/1}`,
    "{tarball: https://example.com/a.tgz}", "{directory: ../a, type: directory}", "{integrity: sha1-AAAA}",
    "{integrity: sha512-AAAA==}", "{}",
  ];
  for (const source of sources) {
    const { packages, problems } = readLockfile(lockfile("  a@1.0.0:", `    resolution: ${source}`));
    assert.match(messages(problems).join(), /^a@1\.0\.0 must come from the npm registry/, source);
    assert.equal(packages.size, 0);
  }
  for (const line of ["    engines: {node: '>=8'}", `    # ${RESOLUTION.trim()}`]) {
    const { problems } = readLockfile(lockfile("  a@1.0.0:", line, "  b@1.0.0:", RESOLUTION));
    assert.equal(problems[0].line, 5);
    assert.match(problems[0].message, /^a@1\.0\.0 must come/);
  }
});

test("refuses an entry or a field it can't read", () => {
  const entries = [
    "  a@https://codeload.github.com/a/b/tar.gz/1:", "  a@file:../a:", "  a@^1.0.0:", "  a@1.0.0: {}", '  "a@1.0.0":',
    "  'a@1.0.0:", "  ? a@1.0.0", " a@1.0.0:", "   a@1.0.0:", "\ta@1.0.0:", "  # a@1.0.0:",
    "  a@1.0.0-rc 1:",
  ];
  for (const entry of entries) {
    const { problems } = readLockfile(lockfile(entry, RESOLUTION));
    assert.deepEqual(messages(problems), [UNREADABLE], entry);
  }
  const fields = ['    "bundledDependencies":', "    bundleDependencies: true", "     engines: {}", "    enginesX: {}", "    ? os"];
  for (const field of fields) {
    const { problems } = readLockfile(lockfile("  a@1.0.0:", RESOLUTION, field, "      - b"));
    assert.deepEqual(messages(problems), [UNREADABLE], field);
  }
});

test("refuses a package that carries others inside it", () => {
  const { problems } = readLockfile(lockfile("  a@1.0.0:", RESOLUTION, "    bundledDependencies:", "      - b"));
  assert.match(messages(problems).join(), /^this package carries others inside it/);
  assert.equal(problems[0].line, 7);
});

test("reads osv-scanner's report", () => {
  const report = {
    results: [
      { packages: [{ package: { name: "a", version: "1.0.0" }, licenses: ["MIT"] }] },
      { packages: [{ package: { name: "@b/c", version: "2.0.0" }, vulnerabilities: [{ id: "GHSA-1" }, { id: "GHSA-2" }] }] },
    ],
  };
  assert.deepEqual(scannedPackages(report), [
    { id: "a@1.0.0", licences: ["MIT"], vulnerabilities: [] },
    { id: "@b/c@2.0.0", licences: [], vulnerabilities: ["GHSA-1", "GHSA-2"] },
  ]);
  assert.deepEqual(scannedPackages({ results: null }), []);
});

test("the scan must cover exactly the lockfile's packages", () => {
  const both = new Set(["a@1.0.0", "b@1.0.0"]);
  assert.deepEqual(coverageProblems(both, [pkg("a@1.0.0"), pkg("b@1.0.0")]), []);
  assert.deepEqual(messages(coverageProblems(both, [pkg("a@1.0.0"), pkg("b@2.0.0")])), [
    "b@1.0.0 is in the lockfile but wasn't scanned",
    "b@2.0.0 was scanned but wasn't read from the lockfile",
  ]);
});

test("reports every vulnerability", () => {
  const scanned = [pkg("a@1.0.0"), pkg("b@1.0.0", { vulnerabilities: ["GHSA-1", "MAL-2"] })];
  assert.deepEqual(messages(vulnerabilityProblems(scanned)), [
    "b@1.0.0 has a known vulnerability: https://osv.dev/GHSA-1",
    "b@1.0.0 has a known vulnerability: https://osv.dev/MAL-2",
  ]);
});

test("allows a package only if every licence it names is on the list", () => {
  const allowed = ["MIT", "Apache-2.0"];
  const problems = (licences) => licenceProblems([pkg("a@1.0.0", { licences })], allowed);
  for (const good of [["MIT"], ["MIT", "Apache-2.0"], ["MIT OR Apache-2.0"], ["(MIT AND Apache-2.0) OR MIT"]]) {
    assert.deepEqual(problems(good), [], good.join());
  }
  const refused = [
    ["GPL-3.0-or-later"], ["MIT", "GPL-2.0"], ["GPL-3.0-or-later OR MIT"], ["MIT AND Zlib"], ["UNKNOWN"], ["mit"],
    ["Apache-2.0 WITH LLVM-exception"], ["MIT+"], [""], ["()"], [],
  ];
  for (const bad of refused) assert.equal(problems(bad).length, 1, bad.join());
});

test("the approved list is the one in ADR-0003", () => {
  const { allowed } = JSON.parse(readFileSync("gates/licences/allowed.json", "utf8"));
  const adr = readFileSync("docs/adr/ADR-0003-visibility-and-ownership.md", "utf8");
  const [, list] = /^5\. Dependencies may use only these licences: (.+?)\. /m.exec(adr);
  assert.deepEqual(allowed, list.split(/, | and /));
});
