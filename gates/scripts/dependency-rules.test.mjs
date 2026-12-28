// Tests of the dependency checks' rules (docs/specs/SPEC-0004-dependency-checks.md).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  coverageProblems,
  fileProblems,
  licenceProblems,
  manifestProblems,
  projectProblems,
  readLockfile,
  scannedPackages,
  vulnerabilityProblems,
} from "./dependency-rules.mjs";

const HASH = `sha512-${"A".repeat(86)}==`;
const RESOLUTION = `    resolution: {integrity: ${HASH}}`;
const lockfile = (...lines) => ["lockfileVersion: '9.0'", "", "packages:", "", ...lines, ""].join("\n");
const UNKNOWN = "this check doesn't know this line, so nothing has checked what it does";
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
  const manifests = ["packages/core/package.yaml", "package.json5", "Package.json", "packages/core/PACKAGE.JSON"];
  assert.deepEqual(fileProblems(["pnpm-lock.yaml", "packages/core/package.json", ...manifests]).map(({ file }) => file), manifests);
  assert.deepEqual(messages(fileProblems(["pnpm-workspace.yaml"])), [
    "this file can name dependencies, but there is no pnpm-lock.yaml",
  ]);
});

test("allows no file for pnpm but the lockfile and the workspace file at the top", () => {
  const refused = [
    ".pnpmfile.cjs", ".pnpmfile.mjs", "packages/core/.PNPMfile.cjs", "packages/core/pnpm-workspace.yaml",
    "PNPM-workspace.yaml", "pnpm-workspace.yml", "pnpm-other.json", ".npmrc", "packages/core/.npmrc",
  ];
  for (const others of [[], ["pnpm-lock.yaml", "pnpm-workspace.yaml"]]) {
    assert.deepEqual(fileProblems([...others, ...refused]).map(({ file }) => file), refused);
  }
  assert.deepEqual(fileProblems(["docs/pnpm.md", "docs/a-pnpm-lock.yaml", "docs/x.npmrc"]), []);
});

test("a package.json outside the lockfile may hold only keys that can't name a package", () => {
  const plain = { name: "a", version: "1.0.0", private: true, license: "UNLICENSED", type: "module", scripts: { b: "c" } };
  const keys = (more, file = "tools/a/package.json", folders = [".", "tools"]) =>
    manifestProblems(file, JSON.stringify({ ...plain, ...more }), new Set(folders)).map(({ message }) => message.split(" ")[0]);
  assert.deepEqual(keys({ engines: { node: ">=26" } }), []);
  assert.deepEqual(keys({ dependencies: { a: "1" }, devEngines: {}, other: 1 }), ['"dependencies"', '"devEngines"', '"other"']);
  assert.deepEqual(keys({ engines: { node: ">=26", runtime: { name: "bun" } } }), ['"engines"']);
  assert.deepEqual(keys({ dependencies: {} }, "package.json", []), ['"dependencies"']);
  assert.deepEqual(keys({ dependencies: {} }, "package.json"), []);
  assert.deepEqual(keys({ dependencies: {} }, "tools/a/package.json", ["tools/a"]), []);
  for (const good of ["pnpm@12.29.0", `pnpm@12.29.0+sha512.${"a".repeat(128)}`]) assert.deepEqual(keys({ packageManager: good }), []);
  for (const bad of ["npm@11.0.0", "xpnpm@12.29.0", "pnpm", "pnpm@12", "pnpm@https://example.com/x.tgz", "pnpm@12.29.0+x"]) {
    assert.deepEqual(keys({ packageManager: bad }), ["packageManager"], bad);
    assert.deepEqual(keys({ packageManager: bad }, "package.json"), ["packageManager"], bad);
  }
});

test("wants a package.json in the repository for every project", () => {
  const files = ["package.json", "apps/cli/package.json", "apps/web/README.md"];
  assert.deepEqual(projectProblems(new Set([".", "apps/cli"]), files), []);
  const refused = ["../other", "apps/web", "apps/../apps/cli", "./apps/cli", "/apps/cli", "Apps/cli", ".."];
  assert.deepEqual(
    messages(projectProblems(new Set([".", ...refused]), files)),
    refused.map((folder) => `the project ${folder} has no package.json in this repository`),
  );
  assert.equal(projectProblems(new Set(["."]), ["apps/cli/package.json"]).length, 1);
});

const PROJECT = `---
lockfileVersion: '9.0'

importers:

  .:
    configDependencies: {}
    packageManagerDependencies:
      pnpm:
        specifier: 12.29.0
        version: 12.29.0

packages:

  '@pnpm/exe.linux-x64@12.29.0':
${RESOLUTION}
    cpu: [x64]

  pnpm@12.29.0:
${RESOLUTION}

snapshots:

  '@pnpm/exe.linux-x64@12.29.0':
    optional: true

  pnpm@12.29.0:
    optionalDependencies:
      '@pnpm/exe.linux-x64': 12.29.0

---
lockfileVersion: '9.0'

settings:
  autoInstallPeers: true

catalogs:
  default:
    a:
      specifier: 1.0.0

overrides:
  b.c: 2.0.0-rc.1

importers:

  .: {}

  apps/cli:
    dependencies:
      '@r/core':
        specifier: workspace:*
        version: link:../../packages/core
      alias:
        specifier: npm:a@1.0.0
        version: a@1.0.0
    devDependencies:
      b.c:
        specifier: 'catalog:'
        version: 2.0.0-rc.1(a@1.0.0)(@pnpm/exe.linux-x64@12.29.0)

  packages/core: {}

packages:

  a@1.0.0:
${RESOLUTION}
    engines: {node: '>=8', other: '# 1'}
    deprecated: not used now
    peerDependenciesMeta:
      '@x/y':
        optional: true

  b.c@2.0.0-rc.1:
${RESOLUTION}

snapshots:

  a@1.0.0: {}

  'b.c@2.0.0-rc.1(a@1.0.0)':
    dependencies:
      '@pnpm/exe.linux-x64': 12.29.0
      a: 1.0.0
      other: a@1.0.0
      peer: link:packages/core
    transitivePeerDependencies:
      - supports-color
`;
/** The lines of PROJECT where a problem is found once `from` (its last use) is replaced by `to`. */
const problemsWith = (from, to) => {
  const at = PROJECT.lastIndexOf(from);
  assert.notEqual(at, -1, from);
  const line = PROJECT.slice(0, at).split("\n").length;
  const { problems } = readLockfile(PROJECT.slice(0, at) + to + PROJECT.slice(at + from.length));
  return problems.map((p) => [p.line - line, p.message]);
};

test("reads every package in every document of a lockfile", () => {
  for (const text of [PROJECT, PROJECT.replaceAll("\n", "\r\n")]) {
    const { packages, folders, problems } = readLockfile(text);
    assert.deepEqual(problems, []);
    assert.deepEqual([...folders], [".", "apps/cli", "packages/core"]);
    assert.deepEqual([...packages], ["@pnpm/exe.linux-x64@12.29.0", "pnpm@12.29.0", "a@1.0.0", "b.c@2.0.0-rc.1"]);
  }
  assert.equal(readLockfile("lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n").packages.size, 0);
  // pnpm's own document says nothing about the project's package.json.
  const own = PROJECT.slice(0, PROJECT.lastIndexOf("---"));
  for (const line of ["", "    configDependencies: {}\n"]) assert.deepEqual([...readLockfile(own.replace(line, "")).folders], []);
});

test("refuses a line it doesn't know, wherever it stands", () => {
  const changes = [
    // the top level
    ["packages:\n", "packages: # x\n"], ["packages:\n", "packages: \n"], ["packages:\n", '"packages":\n'],
    ["packages:\n", "packages: &a\n"], ["packages:\n", "patchedDependencies:\n"], ["packages:\n", " packages:\n"],
    ["lockfileVersion: '9.0'", "lockfileVersion: '6.0'"], ["lockfileVersion: '9.0'", " lockfileVersion: '9.0'"],
    // importers
    ["version: a@1.0.0", "version: file:vendor/a"], ["version: a@1.0.0", "version: https://example.com/a.tgz"],
    ["version: a@1.0.0", "version: a@1.0.0/../b"], ["      a: 1.0.0", "      a: 1.0.0 b"],
    ["version: a@1.0.0", 'version: "l\\x69nk:../../vendor"'], ["      a: 1.0.0", "       a: 1.0.0"],
    ["    devDependencies:", "    otherDependencies:"], ["  packages/core: {}", "  packages/core: {a: b}"],
    // packages
    ["  a@1.0.0:\n", "  a@^1.0.0:\n"], ["  a@1.0.0:\n", "  a@file:vendor:\n"], ["  a@1.0.0:\n", "  'a@1.0.0:\n"],
    ["  a@1.0.0:\n", " a@1.0.0:\n"], ["  a@1.0.0:\n", "  ? a@1.0.0\n"], ["  a@1.0.0:\n", "  a@1.0.0-rc 1:\n"],
    ["    engines:", '    "bundledDependencies":'], ["    engines:", "    bundleDependencies:"], ["    engines:", "     engines:"],
    ["    engines:", "    # engines:"], ["not used now", "x\r  c@file:vendor:"], ["not used now", "x\u2028y"], ["not used", "x\ty"],
    // lines that stand deeper than anything above them allows
    ["  default:\n", ""], ["      specifier: 1.0.0", "        specifier: 1.0.0"],
    // values that don't end on their own line
    ["not used now", '"x'], ["not used now", "'x''"], ["not used now", "{a: ["], ["not used now", '&a "x'], ["not used now", "|-"], ["not used now", "\u{1f6a8} x"],
    ["not used now", "x # y"], ["not used now", "x:"],
    ["{node: '>=8', other: '# 1'}", "{node: '>=8', # }"], ["{node: '>=8', other: '# 1'}", "{node: 8 # }"], ["not used now", "[a, # ]"],
    ["not used now", 'x: "y'], ["{node: '>=8', other: '# 1'}", "{node: '>=8}"], ["        optional: true", '        optional: "true'],
    ["specifier: 1.0.0", 'specifier: "1.0.0'], ["specifier: workspace:*", "specifier: 'workspace:*"], ["b.c: 2.0.0-rc.1", "b.c: [2"],
    ["autoInstallPeers: true", '"autoInstallPeers: true'], ["autoInstallPeers: true", "? autoInstallPeers"],
    // snapshots
    ["  a@1.0.0: {}", "  a@file:vendor/a: {}"], ["      a: 1.0.0", "      a: link:../a b"], ["      a: 1.0.0", "      a: file:vendor/a"],
    ["      - supports-color", "      - [x]"], ["    transitivePeerDependencies:", "    resolution:"],
  ];
  const deprecated =
    "this check reads a deprecation message only on one line that starts plainly (SPEC-0004); avoid this package if you can";
  for (const [from, to] of changes) {
    const reason = from.startsWith("not used") ? deprecated : UNKNOWN;
    assert.deepEqual(problemsWith(from, to)[0], [0, reason], `${from} -> ${to}`);
  }
  assert.deepEqual(problemsWith("  apps/cli:\n", "  apps/cli: {}\n")[0], [1, UNKNOWN]);
  for (const text of ["", "\n", "---\n"]) {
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
    const { problems } = readLockfile(lockfile("  a@1.0.0:", `    resolution: ${source}`));
    assert.match(messages(problems).join(), /^a package must come from the npm registry[^,]*, [^,]*$/, source);
  }
  assert.deepEqual(messages(readLockfile(lockfile("  a@1.0.0:", "    cpu: [x64]")).problems), ["a@1.0.0 has no source"]);
  assert.deepEqual(messages(readLockfile(lockfile("  a@1.0.0:").trimEnd()).problems), ["a@1.0.0 has no source"]);
});

test("refuses a package that packages doesn't list, and a link to anything but a project", () => {
  const unlisted = (id) => [[0, `${id} isn't listed under packages`]];
  assert.deepEqual(problemsWith("  a@1.0.0: {}", "  c@1.0.0: {}"), unlisted("c@1.0.0"));
  assert.deepEqual(problemsWith("      a: 1.0.0", "      a: 1.0.1"), unlisted("a@1.0.1"));
  assert.deepEqual(problemsWith("      a: 1.0.0", "      c: 1.0.0(a@1.0.0)"), unlisted("c@1.0.0"));
  assert.deepEqual(problemsWith("other: a@1.0.0", "other: '@x/c@1.0.0'"), unlisted("@x/c@1.0.0"));
  assert.deepEqual(problemsWith("version: a@1.0.0", "version: c@1.0.0"), unlisted("c@1.0.0"));
  assert.deepEqual(problemsWith("version: 2.0.0-rc.1(", "version: 2.0.0("), unlisted("b.c@2.0.0"));
  const outside = (path) => [[0, `${path} isn't a project of this workspace`]];
  assert.deepEqual(problemsWith("link:../../packages/core", "link:vendor/b"), outside("apps/cli/vendor/b"));
  assert.deepEqual(problemsWith("link:../../packages/core", "link:../../../b"), outside("../b"));
  assert.deepEqual(problemsWith("link:../../packages/core", "link:../.."), []);
  assert.deepEqual(problemsWith("peer: link:packages/core", "peer: link:vendor/b"), outside("vendor/b"));
});

test("refuses a dependency without a version, and a key that stands twice", () => {
  assert.deepEqual(problemsWith("        version: a@1.0.0\n", ""), [[-2, "alias needs a specifier and a version"]]);
  assert.deepEqual(problemsWith("        version: a@1.0.0", "        specifier: a"), [[-2, "alias needs a specifier and a version"]]);
  assert.deepEqual(problemsWith("        specifier: npm:a@1.0.0\n", ""), [[-1, "alias needs a specifier and a version"]]);
  const twice = [
    ["  packages/core: {}", "  packages/core: {}\n  packages/core:"],
    ["  packages/core: {}", "  packages/core: {}\nimporters:"], ["  a@1.0.0: {}", "  a@1.0.0: {}\n  'a@1.0.0':"],
    ["    peerDependenciesMeta:", `  a@1.0.0:\n${RESOLUTION}\n    peerDependenciesMeta:`],
  ];
  for (const [from, to] of twice) {
    assert.deepEqual(messages(readLockfile(PROJECT.replace(from, () => to)).problems), ["this key stands twice in the same document"], to);
  }
});

test("refuses a package that carries others inside it", () => {
  const { problems } = readLockfile(lockfile("  a@1.0.0:", RESOLUTION, "    bundledDependencies:", "      - b"));
  assert.deepEqual(messages(problems), ["this package carries others inside it, which nothing checks"]);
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
  const problems = (licences) => licenceProblems([pkg("a@1.0.0", { licences })], { allowed, exceptions: {} });
  for (const good of [["MIT"], ["MIT", "Apache-2.0"], ["MIT OR Apache-2.0"], ["(MIT AND Apache-2.0) OR MIT"]]) {
    assert.deepEqual(problems(good), [], good.join());
  }
  const refused = [
    ["GPL-3.0-or-later"], ["MIT", "GPL-2.0"], ["GPL-3.0-or-later OR MIT"], ["MIT AND Zlib"], ["UNKNOWN"], ["mit"],
    ["Apache-2.0 WITH LLVM-exception"], ["MIT+"], [""], ["()"], [],
  ];
  for (const bad of refused) assert.equal(problems(bad).length, 1, bad.join());
});

test("an exception holds for its own package only", () => {
  const list = { allowed: ["MIT"], exceptions: { a: ["X-1"], "@s/b": ["Y-1"] } };
  const problems = (id, ...licences) => licenceProblems([pkg(id, { licences })], list).length;
  for (const id of ["a@1.0.0", "a@2.0.0-rc.1"]) assert.equal(problems(id, "X-1"), 0, id);
  assert.equal(problems("@s/b@1.0.0", "MIT AND Y-1"), 0);
  assert.equal(problems("a@1.0.0", "X-1", "MIT"), 0);
  for (const id of ["b@1.0.0", "@s/a@1.0.0", "a-b@1.0.0", "A@1.0.0", "constructor@1.0.0"]) assert.equal(problems(id, "X-1"), 1, id);
  for (const licence of ["Y-1", "X-1 OR GPL-3.0-only", "X-10"]) assert.equal(problems("a@1.0.0", licence), 1, licence);
});

test("the approved list and the exceptions are the ones in ADR-0003 and ADR-0009", () => {
  const { allowed, exceptions } = JSON.parse(readFileSync("gates/licences/allowed.json", "utf8"));
  const adr = readFileSync("docs/adr/ADR-0003-visibility-and-ownership.md", "utf8");
  const [, list] = /^5\. Dependencies may use only these licences: (.+?)\. /m.exec(adr);
  assert.deepEqual(allowed, list.split(/, | and /));
  const second = readFileSync("docs/adr/ADR-0009-two-more-licences.md", "utf8");
  const decided = [...second.matchAll(/^\d+\. The package `(.+?)` may have the licence (.+?)\. /gm)];
  assert.deepEqual(exceptions, Object.fromEntries(decided.map(([, name, licence]) => [name, [licence]])));
});
