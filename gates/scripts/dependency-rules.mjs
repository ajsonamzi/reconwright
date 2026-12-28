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

// The only lines a lockfile may hold, by section, as pnpm 12 writes them. A new kind of line
// fails until it is added here.
const quoted = (text) => `(?:'${text}'|${text})`;
const lines = (...shapes) => new RegExp(`^(?:${shapes.join("|")})$`);
const NAME = "(?:@[\\w.~-]+/)?[\\w.~-]+";
const VERSION = "\\d+\\.\\d+\\.\\d+(?:[-+][\\w.+-]+)?";
const ID = `(?<id>${NAME}@${VERSION})`;
const PEERS = "(?:\\([^\\s']+\\))?"; // the peer packages a copy was resolved with
const SECTIONS = {
  // These three only record settings. What they lead to stands in the other sections.
  "settings:": lines(" {2}.+"),
  "catalogs:": lines(" {2}.+"),
  "overrides:": lines(" {2}.+"),
  "importers:": lines(
    " {2}(?<project>[\\w./@-]+):(?: \\{\\})?",
    " {4}(?:dependencies|(?:dev|optional|config|packageManager)Dependencies):(?: \\{\\})?",
    ` {6}${quoted(NAME)}:`,
    " {8}specifier: .+",
    ` {8}version: ${quoted(`(?:${NAME}@)?${VERSION}${PEERS}`)}`,
    " {8}version: link:(?<link>[\\w./@-]+)",
  ),
  "packages:": lines(
    ` {2}${quoted(ID)}:`,
    ` {4}resolution: \\{integrity: sha512-[A-Za-z0-9+/]{86}==\\}`,
    " {4}(?:cpu|os|libc|engines|hasBin|peerDependencies|peerDependenciesMeta|deprecated):(?: .+)?",
    " {6}.+",
  ),
  "snapshots:": lines(
    ` {2}${quoted(ID + PEERS)}:(?: \\{\\})?`,
    " {4}(?:dependencies|optionalDependencies|transitivePeerDependencies):",
    " {4}optional: true",
    ` {6}${quoted(NAME)}: ${quoted(`(?:${NAME}@)?${VERSION}${PEERS}`)}`,
    ` {6}- ${quoted(NAME)}`,
  ),
};
const START = "lockfileVersion: '9.0'";
// Control characters. YAML ends a line at some of them, such as a lone carriage return, so they
// could hide one. The shapes themselves refuse the other line ends, U+2028 and U+2029.
const ODD_CHARACTER = /\p{Cc}/u;
const UNKNOWN_LINE = "this check doesn't know this line, so nothing has checked what it does";

/** Why a line that matches no shape is refused, in more detail where that helps. */
function reasonFor(section, source) {
  if (section === "packages:" && source.startsWith("    resolution:")) {
    return "a package must come from the npm registry, with nothing but a SHA-512 hash as its source";
  }
  if (section === "packages:" && source.startsWith("    bundledDependencies:")) {
    return "this package carries others inside it, which nothing checks";
  }
  return UNKNOWN_LINE;
}

/**
 * Reads the packages in a pnpm lockfile. A line this doesn't know is a problem, never skipped.
 * pnpm can write two YAML documents in the file, one for itself and one for the project.
 * @param {string} text
 * @returns {{ packages: Set<string>, problems: Problem[] }} packages as name@version
 */
export function readLockfile(text) {
  const problems = [];
  const packages = new Set();
  const copies = []; // the packages under snapshots, which pnpm installs
  const folders = new Set(); // the workspace's own projects
  const links = [];
  const all = text.split(/\r?\n/);
  let section = "---"; // a document opens with START, and then holds sections
  let folder = "";
  all.forEach((source, i) => {
    const line = i + 1;
    const problem = (message) => problems.push({ file: LOCKFILE, line, message });
    if (source === "") return;
    const opens = section === "---" ? source === START : Object.hasOwn(SECTIONS, source);
    if (opens || source === "---") {
      section = source;
      return;
    }
    const match = ODD_CHARACTER.test(source) ? null : SECTIONS[section]?.exec(source);
    if (!match) return problem(reasonFor(section, source));
    const { id, project, link } = match.groups ?? {};
    if (project) folders.add((folder = project));
    if (link) links.push({ line, to: posix.join(folder, link) });
    if (id && section === "snapshots:") copies.push({ line, id });
    if (id && section === "packages:") {
      packages.add(id);
      if (!all[i + 1]?.startsWith("    resolution:")) problem(`${id} has no source`);
    }
  });
  const late = (line, message) => problems.push({ file: LOCKFILE, line, message });
  for (const { line, id } of copies) if (!packages.has(id)) late(line, `${id} isn't listed under packages`);
  for (const { line, to } of links) if (!folders.has(to)) late(line, `${to} isn't a project of this workspace`);
  if (!all.includes(START)) late(undefined, "this isn't a version 9.0 lockfile");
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
