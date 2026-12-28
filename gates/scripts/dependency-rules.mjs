// The rules of the dependency checks (docs/specs/SPEC-0004-dependency-checks.md). No input or
// output here, so gates/scripts/dependency-rules.test.mjs can test them directly.
import { posix } from "node:path";

/** @typedef {{ message: string, file?: string, line?: number }} Problem */

export const LOCKFILE = "pnpm-lock.yaml";
const OTHER_LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "bun.lock", "bun.lockb"];
const OTHER_MANIFESTS = ["package.json5", "package.yaml"]; // pnpm reads these too
const SCANNER_SETTINGS = "osv-scanner.toml";
const WORKSPACE = "pnpm-workspace.yaml";
/** Names that pnpm reads or may come to read. Only LOCKFILE and WORKSPACE are in use, at the top. */
const PNPM_FILE = /^(?:pnpm-|\.pnpm|\.npmrc$)/;
/** The only keys a package.json may have if the lockfile doesn't cover it. */
const PLAIN_KEYS = ["name", "version", "private", "license", "description", "type", "packageManager", "scripts"];
const PNPM = /^pnpm@\d+\.\d+\.\d+(\+sha512\.[0-9a-f]{128})?$/;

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
    if (OTHER_LOCKFILES.includes(name)) {
      return [{ file, message: `the only lockfile is ${LOCKFILE} at the top of the repository` }];
    }
    // Windows and macOS open Package.json as package.json, but the checks look for the exact name.
    const otherCapitals = name === "package.json" && posix.basename(file) !== name;
    if (OTHER_MANIFESTS.includes(name) || otherCapitals) return [{ file, message: "write this file as package.json" }];
    if (file === WORKSPACE && !hasLockfile) {
      return [{ file, message: `this file can name dependencies, but there is no ${LOCKFILE}` }];
    }
    // Anywhere else a file for pnpm can start a workspace of its own, run code or change the registry.
    if (PNPM_FILE.test(name) && file !== LOCKFILE && file !== WORKSPACE) {
      return [{ file, message: `the only files for pnpm are ${LOCKFILE} and ${WORKSPACE}, at the top of the repository` }];
    }
    return [];
  });
}

/**
 * What a package.json could install that the lockfile doesn't have. pnpm has many keys for that,
 * engines and devEngines among them, so every key that isn't known to be harmless counts.
 * @param {string} file
 * @param {string} text
 * @param {Set<string>} folders the projects in the lockfile
 * @returns {Problem[]}
 */
export function manifestProblems(file, text, folders) {
  const { engines, ...rest } = JSON.parse(text);
  if (!PNPM.test(rest.packageManager ?? "pnpm@0.0.0")) {
    return [{ file, message: "packageManager must be pnpm with an exact version, such as pnpm@1.2.3" }];
  }
  if (folders.has(posix.dirname(file))) return [];
  const keys = Object.keys(rest).filter((key) => !PLAIN_KEYS.includes(key));
  if (Object.keys(engines ?? {}).some((key) => key !== "node")) keys.push("engines");
  return keys.map((key) => ({ file, message: `"${key}" can name a package, but ${LOCKFILE} doesn't cover this file` }));
}

// The only lines a lockfile may hold, by section, as pnpm 12 writes them. A new kind of line
// fails until it is added here.
const quoted = (text) => `(?:'${text}'|${text})`;
const lines = (...shapes) => new RegExp(`^(?:${shapes.join("|")})$`);
const NAME = "(?:@[\\w.~-]+/)?[\\w.~-]+";
const VERSION = "\\d+\\.\\d+\\.\\d+(?:[-+][\\w.+-]+)?";
const ID = `(?<id>${NAME}@${VERSION})`;
// A value that ends on its own line. An open quote or bracket could swallow the lines after it, and
// a # can hide the closing bracket.
const SINGLE = "'(?:[^']|'')*'";
const DOUBLE = '"(?:[^"\\\\]|\\\\.)*"';
const FLOW = `[[{](?:[^'"[\\]{}#]|${SINGLE}|${DOUBLE})*[\\]}]`;
const PLAIN = "[\\w./^~<=(](?:(?!: | #).)*(?<![ :])";
const VALUE = `(?:${SINGLE}|${DOUBLE}|${FLOW}|${PLAIN})`;
const FREE = `(?:- )?(?:(?:${SINGLE}|${PLAIN}):(?: ${VALUE})?|${VALUE})`;
const PEERS = "(?:\\([^\\s']+\\))?"; // the peer packages a copy was resolved with
// What a dependency leads to: a version, or name@version if it goes by another name here.
const TARGET = `(?<target>(?:${NAME}@)?${VERSION})`;
const LINK = "link:(?<link>[\\w./@-]+)";
const SECTIONS = {
  // These three only record settings. What they lead to stands in the other sections.
  "settings:": lines(` {2,}${FREE}`),
  "catalogs:": lines(` {2,}${FREE}`),
  "overrides:": lines(` {2,}${FREE}`),
  "importers:": lines(
    " {2}(?<project>[\\w./@-]+):(?: \\{\\})?",
    " {4}(?:dependencies|(?:dev|optional|(?<own>config|packageManager))Dependencies):(?: \\{\\})?",
    ` {6}${quoted(`(?<name>${NAME})`)}:`,
    ` {8}specifier: ${VALUE}`,
    ` {8}version: (?:${quoted(TARGET + PEERS)}|${LINK})`,
  ),
  "packages:": lines(
    ` {2}${quoted(ID)}:`,
    ` {4}resolution: \\{integrity: sha512-[A-Za-z0-9+/]{86}==\\}`,
    ` {4}(?:cpu|os|libc|engines|hasBin|peerDependencies|peerDependenciesMeta|deprecated):(?: ${VALUE})?`,
    ` {6,}${FREE}`,
  ),
  "snapshots:": lines(
    ` {2}${quoted(ID + PEERS)}:(?: \\{\\})?`,
    " {4}(?:dependencies|optionalDependencies|transitivePeerDependencies):",
    " {4}optional: true",
    ` {6}${quoted(`(?<name>${NAME})`)}: (?:${quoted(TARGET + PEERS)}|${LINK})`,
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
  if (section === "packages:" && source.startsWith("    deprecated:")) {
    return "this check reads a deprecation message only on one line that starts plainly (SPEC-0004); avoid this package if you can";
  }
  return UNKNOWN_LINE;
}

/**
 * Reads the packages in a pnpm lockfile. A line this doesn't know is a problem, never skipped.
 * pnpm can write two YAML documents in the file, one for itself and one for the project.
 * @param {string} text
 * @returns {{ packages: Set<string>, folders: Set<string>, problems: Problem[] }} packages as
 *   name@version, and the folders of the workspace's projects
 */
export function readLockfile(text) {
  const problems = [];
  const packages = new Set();
  const named = []; // the packages that importers and snapshots lead to, which pnpm installs
  const folders = new Set();
  const links = [];
  const all = text.split(/\r?\n/);
  let section = "---"; // a document opens with START, and then holds sections
  const seen = new Set();
  let folder = "";
  let dependency = "";
  let deepest = 0;
  all.forEach((source, i) => {
    const line = i + 1;
    const problem = (message) => problems.push({ file: LOCKFILE, line, message });
    if (source === "") return;
    // A line stands at most one step deeper than the one before, and only under a bare key.
    // Otherwise it could pass for a level it isn't on.
    const indent = source.search(/\S/);
    const fits = indent <= deepest;
    deepest = source.endsWith(":") ? indent + 2 : indent;
    /** Some YAML readers take the last of two equal keys and some the first, so neither will do. */
    const once = (key) => (seen.has(key) ? problem("this key stands twice in the same document") : seen.add(key));
    const opens = section === "---" ? source === START : Object.hasOwn(SECTIONS, source);
    if (opens || source === "---") {
      section = source;
      if (opens) once(source);
      else seen.clear();
      return;
    }
    const match = fits && !ODD_CHARACTER.test(source) ? SECTIONS[section]?.exec(source) : null;
    if (!match) return problem(reasonFor(section, source));
    const { id, project, own, name, target, link } = match.groups ?? {};
    if (project || id) once(section + source.replaceAll(/'|:(?: \{\})?$/g, ""));
    if (project) folders.add((folder = project));
    if (own) folders.delete(folder); // this document is pnpm's own, not the project's
    if (name) dependency = name;
    if (name && section === "importers:" && !/^ {8}specifier: .*\n {8}version: /.test(`${all[i + 1]}\n${all[i + 2]}`)) {
      problem(`${name} needs a specifier and a version`);
    }
    if (target) named.push({ line, id: /.@/.test(target) ? target : `${dependency}@${target}` });
    if (id && section === "snapshots:") named.push({ line, id });
    // Under snapshots a link starts at the top of the repository.
    if (link) links.push({ line, to: posix.join(section === "importers:" ? folder : ".", link) });
    if (id && section === "packages:") {
      packages.add(id);
      if (!all[i + 1]?.startsWith("    resolution:")) problem(`${id} has no source`);
    }
  });
  const late = (line, message) => problems.push({ file: LOCKFILE, line, message });
  for (const { line, id } of named) if (!packages.has(id)) late(line, `${id} isn't listed under packages`);
  for (const { line, to } of links) if (!folders.has(to)) late(line, `${to} isn't a project of this workspace`);
  if (!all.includes(START)) late(undefined, "this isn't a version 9.0 lockfile");
  return { packages, folders, problems };
}

/**
 * Projects without a package.json in this repository, such as a folder outside it: nothing has
 * looked at what they hold.
 * @param {Set<string>} folders the projects in the lockfile
 * @param {string[]} files every path in the repository
 * @returns {Problem[]}
 */
export function projectProblems(folders, files) {
  return [...folders]
    .filter((folder) => !files.includes(folder === "." ? "package.json" : `${folder}/package.json`))
    .map((folder) => ({ file: LOCKFILE, message: `the project ${folder} has no package.json in this repository` }));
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
 * every licence must be on the list, or be an exception for that package.
 * @param {{ id: string, licences: string[] }[]} scanned
 * @param {{ allowed: string[], exceptions: Record<string, string[]> }} list exceptions by package name
 * @returns {Problem[]}
 */
export function licenceProblems(scanned, { allowed, exceptions }) {
  const isAllowed = (id, expression) => {
    const packageName = id.slice(0, id.lastIndexOf("@"));
    const forThis = Object.hasOwn(exceptions, packageName) ? exceptions[packageName] : [];
    const names = expression.split(/ AND | OR |[()]/).map((name) => name.trim()).filter(Boolean);
    return names.length > 0 && names.every((licence) => allowed.includes(licence) || forThis.includes(licence));
  };
  return scanned
    .filter(({ id, licences }) => licences.length === 0 || !licences.every((licence) => isAllowed(id, licence)))
    .map(({ id, licences }) => ({
      message: `${id} has the licence "${licences.join(", ") || "none"}", which isn't on the approved list`,
    }));
}
