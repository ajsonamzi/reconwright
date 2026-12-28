// The rules of the dependency checks (docs/specs/SPEC-0004-dependency-checks.md). No input or
// output here, so gates/scripts/dependency-rules.test.mjs can test them directly.
import { posix } from "node:path";

/** @typedef {{ message: string, file?: string, line?: number }} Problem */

export const LOCKFILE = "pnpm-lock.yaml";
const OTHER_LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "bun.lock", "bun.lockb"];
const OTHER_MANIFESTS = ["package.json5", "package.yaml"]; // pnpm reads these too
const SCANNER_SETTINGS = "osv-scanner.toml";
const WORKSPACE = "pnpm-workspace.yaml";
const DEPENDENCY_KEYS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
  "bundleDependencies",
  "bundledDependencies",
];

/**
 * Files that would let a package past the checks.
 * @param {string[]} files every path in the repository
 * @returns {Problem[]}
 */
export function fileProblems(files) {
  const hasLockfile = files.includes(LOCKFILE);
  return files.flatMap((file) => {
    const name = posix.basename(file).toLowerCase();
    if (name === SCANNER_SETTINGS) {
      return [{ file, message: `${SCANNER_SETTINGS} can hide packages from the scan, so it may not exist` }];
    }
    // pnpm can also keep a lockfile for each branch, such as pnpm-lock.main.yaml.
    if (OTHER_LOCKFILES.includes(name) || (name.startsWith("pnpm-lock.") && file !== LOCKFILE)) {
      return [{ file, message: `the only lockfile is ${LOCKFILE} at the top of the repository` }];
    }
    if (OTHER_MANIFESTS.includes(name)) return [{ file, message: "write this file as package.json" }];
    if (name === WORKSPACE && !hasLockfile) {
      return [{ file, message: `this file can name dependencies, but there is no ${LOCKFILE}` }];
    }
    return [];
  });
}

/**
 * Whether a package.json names any dependency.
 * @param {string} text
 */
export function namesDependencies(text) {
  const manifest = JSON.parse(text);
  return DEPENDENCY_KEYS.some((key) => {
    const value = manifest[key];
    return value === true || Object.keys(value ?? {}).length > 0;
  });
}

// The only lines allowed at the top level and in a package, as pnpm 12 writes them. A new kind of
// line fails until it is added here.
const TOP_LEVEL = /^(---|lockfileVersion: '9\.0'|(settings|catalogs|overrides|importers|packages|snapshots):)$/;
const ENTRY = /^ {2}(?<quote>'?)(?<id>(?:@[\w.~-]+\/)?[\w.~-]+@\d+\.\d+\.\d+(?:[-+][\w.+-]+)?)\k<quote>:$/;
const FROM_REGISTRY = /^ {4}resolution: \{integrity: sha512-[A-Za-z0-9+/]{86}==\}$/;
const FIELD = /^ {4}(resolution|cpu|os|libc|engines|hasBin|peerDependencies|peerDependenciesMeta|deprecated):( |$)/;
const BUNDLED = /^ {4}bundledDependencies:/;
const NESTED = /^ {6}/;

/**
 * Reads the packages in a pnpm lockfile. A line this doesn't know is a problem, never skipped.
 * pnpm can write two YAML documents in the file, one for itself and one for the project, so
 * there can be more than one packages section.
 * @param {string} text
 * @returns {{ packages: Set<string>, problems: Problem[] }} packages as name@version
 */
export function readLockfile(text) {
  const packages = new Set();
  const problems = [];
  const lines = text.split(/\r?\n/);
  let inPackages = false;
  lines.forEach((source, i) => {
    const problem = (message) => problems.push({ file: LOCKFILE, line: i + 1, message });
    if (source === "") return;
    if (/^\S/.test(source)) {
      inPackages = source === "packages:";
      if (!TOP_LEVEL.test(source)) problem("this isn't a line that pnpm writes in a version 9.0 lockfile");
      return;
    }
    if (!inPackages || FIELD.test(source) || NESTED.test(source)) return;
    if (BUNDLED.test(source)) return problem("this package carries others inside it, which nothing checks");
    const id = ENTRY.exec(source)?.groups.id;
    if (!id) problem("a package needs a plain name, an exact version and only the fields pnpm writes");
    else if (!FROM_REGISTRY.test(lines[i + 1] ?? "")) {
      problem(`${id} must come from the npm registry, with nothing but a SHA-512 hash as its source`);
    } else packages.add(id);
  });
  if (!lines.includes("lockfileVersion: '9.0'")) {
    problems.push({ file: LOCKFILE, message: "this isn't a version 9.0 lockfile" });
  }
  return { packages, problems };
}

/**
 * The packages in osv-scanner's JSON report.
 * @param {any} report
 * @returns {{ id: string, licences: string[], vulnerabilities: string[] }[]}
 */
export function scannedPackages(report) {
  return (report.results ?? []).flatMap((result) =>
    (result.packages ?? []).map((entry) => ({
      id: `${entry.package.name}@${entry.package.version}`,
      licences: entry.licenses ?? [],
      vulnerabilities: (entry.vulnerabilities ?? []).map(({ id }) => id),
    })),
  );
}

/**
 * Differences between the lockfile's packages and the scanned ones.
 * @param {Set<string>} packages
 * @param {{ id: string }[]} scanned
 * @returns {Problem[]}
 */
export function coverageProblems(packages, scanned) {
  const ids = new Set(scanned.map(({ id }) => id));
  return [
    ...[...packages.difference(ids)].map((id) => ({ message: `${id} is in the lockfile but wasn't scanned` })),
    ...[...ids.difference(packages)].map((id) => ({ message: `${id} was scanned but wasn't read from the lockfile` })),
  ];
}

/** @returns {Problem[]} */
export function vulnerabilityProblems(scanned) {
  return scanned.flatMap(({ id, vulnerabilities }) =>
    vulnerabilities.map((v) => ({ message: `${id} has a known vulnerability: https://osv.dev/${v}` })),
  );
}

/**
 * Packages that name a licence outside the list, or none. In an expression such as "MIT OR X",
 * every licence must be on the list.
 * @returns {Problem[]}
 */
export function licenceProblems(scanned, allowed) {
  const isAllowed = (expression) => {
    const names = expression.split(/ AND | OR |[()]/).map((name) => name.trim()).filter(Boolean);
    return names.length > 0 && names.every((name) => allowed.includes(name));
  };
  return scanned
    .filter(({ licences }) => licences.length === 0 || !licences.every(isAllowed))
    .map(({ id, licences }) => ({
      message: `${id} has the licence "${licences.join(", ") || "none"}", which isn't on the approved list`,
    }));
}
