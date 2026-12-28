// The rules of the dependency checks (docs/specs/SPEC-0004-dependency-checks.md). No input or
// output here, so gates/scripts/dependency-rules.test.mjs can test them directly.
import { posix } from "node:path";

/** @typedef {{ message: string, file?: string, line?: number }} Problem */

export const LOCKFILE = "pnpm-lock.yaml";
const OTHER_LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "bun.lock", "bun.lockb"];
const SCANNER_SETTINGS = "osv-scanner.toml";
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
  return files.flatMap((file) => {
    const name = posix.basename(file).toLowerCase();
    if (name === SCANNER_SETTINGS) {
      return [{ file, message: `${SCANNER_SETTINGS} can hide packages from the scan, so it may not exist` }];
    }
    if (OTHER_LOCKFILES.includes(name) || (name === LOCKFILE && file !== LOCKFILE)) {
      return [{ file, message: `the only lockfile is ${LOCKFILE} at the top of the repository` }];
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

const ENTRY = /^ {2}(?<quote>'?)(?<id>(?:@[\w.~-]+\/)?[\w.~-]+@\d+\.\d+\.\d+(?:[-+][\w.+-]+)?)\k<quote>:$/;
const FROM_REGISTRY = /^ {4}resolution: \{integrity: sha512-[A-Za-z0-9+/]{86}==\}$/;
const BUNDLED = /^ {4}bundledDependencies:/;

/**
 * Reads the packages in a pnpm lockfile. An entry this can't read is a problem, never skipped.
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
    if (/^\S/.test(source)) inPackages = source === "packages:";
    if (!inPackages || !/^\s+\S/.test(source)) return;
    if (BUNDLED.test(source)) problem("this package carries others inside it, which nothing checks");
    if (/^ {4}/.test(source)) return;
    const id = ENTRY.exec(source)?.groups.id;
    if (!id) problem("a package needs a plain name and an exact version");
    else if (!FROM_REGISTRY.test(lines[i + 1] ?? "")) {
      problem(`${id} must come from the npm registry, with nothing but a SHA-512 hash as its source`);
    } else packages.add(id);
  });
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
