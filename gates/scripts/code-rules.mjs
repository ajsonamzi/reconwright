// The rules of the code checks (docs/specs/SPEC-0005-code-checks.md, SPEC-0006-imports-and-unit-tests.md
// and SPEC-0007-mutation-testing.md). No input or output here, so gates/scripts/code-rules.test.mjs can
// test them directly.
import { posix } from "node:path";
import { findPersonalNumbers } from "./privacy-rules.mjs";

/** @typedef {{ message: string, file?: string }} Problem */

const CODE = /\.[cm]?[jt]sx?$/i;
const PRODUCT = /^(?:packages|apps)\//i;
const SOURCE = /^(?:packages|apps)\/[a-z\d-]+\/src\/(?:[\w-]+\/)*[\w-]+\.ts$/;
const TEST = /^(?:packages|apps)\/[a-z\d-]+\/test\/(?:[\w-]+\/)*[\w-]+\.test\.ts$/;
const TEST_HELPER = /^(?:packages|apps)\/[a-z\d-]+\/test\/(?:[\w-]+\/)*[\w-]+\.ts$/;
const ABOUT_PACKAGE = /^(?:packages|apps)\/[a-z\d-]+\/(?:package\.json|README\.md)$/;
// A .json file must be known by name: ESLint, for one, reads its list of accepted errors from one.
const TEXT = /\.(?:md|ya?ml)$/;
const KNOWN = ["LICENSE", "package.json", ".editorconfig", ".gitattributes", ".gitignore", ".node-version", ".github/CODEOWNERS"];
/** The modules of Node's that product code and its tests may use. The others include some that start code, load it or write files. */
const NODE = /^(?:node:)?(?:assert|buffer|crypto|events|path|perf_hooks|readline|stream|timers|url|util)$/;
const FILES = /^(?:node:)?fs$/;
const APP_SOURCE = /^apps\/[^/]+\/src\//;
/** The settings of the tools. gates/settings/ holds the gate's own copy of each. */
export const SETTINGS = [
  ".prettierrc.json", "dependency-cruiser.config.js", "eslint.config.js", "stryker.config.js", "tsconfig.json", "vitest.config.ts",
];

/**
 * The code these checks cover: all of it except the gates, which have checks of their own.
 * @param {string[]} files every path in the repository
 */
export const codeFiles = (files) => files.filter((file) => CODE.test(file) && !file.startsWith("gates/"));

/** @param {string[]} files */
export const sourceFiles = (files) => files.filter((file) => SOURCE.test(file));

/** @param {string[]} files */
export const productFiles = (files) => codeFiles(files).filter((file) => PRODUCT.test(file));

/**
 * Files that stand where a check would miss them. Only known kinds of file are allowed, because code
 * can be written in more languages than a list could name. gates/ has checks of its own.
 * @param {string[]} files every path in the repository
 * @returns {Problem[]}
 */
export function placeProblems(files) {
  const inPackage = [SOURCE, TEST, TEST_HELPER, ABOUT_PACKAGE];
  return files.flatMap((file) => {
    if (file.startsWith("gates/")) return [];
    if (PRODUCT.test(file)) {
      if (inPackage.some((place) => place.test(file))) return [];
      const message = "product code must be a .ts file in <package>/src/ or <package>/test/, and only package.json and README.md may stand beside them";
      return [{ file, message }];
    }
    if (TEXT.test(file) || KNOWN.includes(file) || SETTINGS.includes(file)) return [];
    return [{ file, message: "this kind of file may not stand here; code belongs in packages/ or apps/" }];
  });
}

/**
 * Settings files that differ from the gate's own copy. One setting is enough to hide code from a
 * tool, and there are too many to name, so every change to them is a change to the gate as well.
 * @param {(path: string) => string | null} read the text of a file, or null if there is none
 * @returns {Problem[]}
 */
export function settingsProblems(read) {
  return SETTINGS.filter((file) => {
    const approved = read(`gates/settings/${file}`);
    return approved === null || read(file) !== approved;
  }).map((file) => ({ file, message: `these settings aren't the same as gates/settings/${file}` }));
}

/**
 * Files a tool should have read, but didn't.
 * @param {string[]} files
 * @param {string[]} read the tool's own list, relative to the repository, with forward slashes
 * @param {string} settings the file that decides what the tool reads
 * @returns {Problem[]}
 */
export function unreadProblems(files, read, settings) {
  const known = new Set(read);
  return files
    .filter((file) => !known.has(file))
    .map((file) => ({ file, message: `${settings} leaves this file out, so this check can't see it` }));
}

/**
 * A tool's output without the lines that hold a possible ID or card number. Tools show file names and
 * values from the code, and CI logs are public.
 * @param {string} output
 */
export const printable = (output) =>
  output
    .split("\n")
    .map((line) => (findPersonalNumbers(line).length > 0 ? "(line not shown: it holds a possible ID or card number)" : line))
    .join("\n");

/** The package or app a file is part of, such as "packages/core". */
const packageOf = (file) => file.split("/").slice(0, 2).join("/");

/**
 * Why a file may not import something, or null if it may. Allowed are files of the same package, some
 * of Node's modules, and a package that package.json declares: for src/ under "dependencies", so that it's there
 * when the code runs, and for test/ also under "devDependencies". A test may also use Vitest. The other
 * tools of the repository aren't for tests: some can load code that these rules never see.
 * @param {string} file
 * @param {{ module: string, resolved: string, coreModule: boolean, dependencyTypes?: string[] }} dependency from dependency-cruiser's report
 * @param {Record<string, any>} manifests every package.json, by its folder
 */
function importProblem(file, { module, resolved, coreModule, dependencyTypes = [] }, manifests) {
  const own = packageOf(file);
  if (/^\.\.?\//.test(module)) {
    const path = posix.join(posix.dirname(file), module);
    if (!path.startsWith(`${own}/`) || path.includes("/node_modules/")) {
      return "a path may not lead out of the package; declare the other package and import it by name";
    }
    // The compiler reads "./a.js" as a.ts, but Node doesn't.
    return path === resolved ? null : `Node wouldn't find it; write the path of ${resolved} itself`;
  }
  const name = /^(?:@[^/]+\/)?[^/]+/.exec(module)?.[0] ?? module;
  // A test anywhere else would never run, or run without this check seeing it.
  if (/^(?:node:)?test$/.test(name)) return "tests use Vitest, so the check of the tests sees them";
  if (name === "vitest" && !TEST.test(file)) return "only a .test.ts file in test/ may use Vitest, because no other is run";
  // ESLint limits what may be taken from "vitest", but not from its other entries.
  if (name === "vitest") return module === name ? null : 'use Vitest as import { test } from "vitest"';
  // Its failure can end a test before expect() is reached, and the rules for tests go by expect().
  if (/^(?:node:)?assert$/.test(name) && !SOURCE.test(file)) return "tests check with expect(), which the rules for tests know";
  if (/^(?:node:)?module$/.test(name)) return "it can load code in ways these rules can't see";
  if (coreModule) {
    // Node removes an "import type" before it runs the code.
    if (NODE.test(name) || dependencyTypes.includes("type-only") || (FILES.test(name) && APP_SOURCE.test(file))) return null;
    if (FILES.test(name)) return "only the src/ of an app may use it; pass the content of a file as an argument";
    return "product code may not use this module of Node's; SPEC-0006 has the list of those it may";
  }
  const { dependencies, devDependencies } = manifests[own] ?? {};
  const declared = SOURCE.test(file) ? { ...dependencies } : { ...devDependencies, ...dependencies };
  // Types that are published by themselves are declared as "@types/foo", but imported from "foo".
  const types = `@types/${name.replace(/^@/, "").replace("/", "__")}`;
  const onlyTypes = dependencyTypes.includes("type-only") && resolved.includes(`node_modules/${types}/`);
  const key = onlyTypes && !Object.hasOwn(declared, name) ? types : name;
  if (!Object.hasOwn(declared, key)) return `${own}/package.json doesn't declare it for this use`;
  if (String(declared[key]).startsWith("npm:")) return "it is declared under another name than its own, so these rules can't judge it";
  // A declared name can be a link to any folder.
  if (!PRODUCT.test(resolved) && !/(?:^|\/)node_modules\//.test(resolved)) return `it leads to ${resolved}, outside packages/ and apps/`;
  return null;
}

/**
 * What dependency-cruiser found. With a JSON report it exits with 0 however many errors there are, so
 * only the report shows them.
 * @param {string[]} files the product code
 * @param {any} report its JSON report
 * @param {Record<string, any>} manifests every package.json, by its folder
 * @returns {Problem[]}
 */
export function importProblems(files, report, manifests) {
  const broken = report.summary.violations.map(({ from, to, rule }) => ({ file: from, message: `${rule.name}: uses ${to}` }));
  const refused = report.modules
    .filter(({ source }) => files.includes(source))
    .flatMap(({ source, dependencies }) =>
      dependencies.map((dependency) => ({ file: source, module: dependency.module, why: importProblem(source, dependency, manifests) })),
    )
    .filter(({ why }) => why !== null)
    .map(({ file, module, why }) => ({ file, message: `imports "${module}": ${why}` }));
  // With another entry, or one for each kind of reader, users could get other code than the checks read.
  const entries = Object.entries(manifests)
    .filter(([folder, { exports }]) => folder.startsWith("packages/") && exports !== "./src/index.ts")
    .map(([folder]) => ({ file: `${folder}/package.json`, message: '"exports" must be "./src/index.ts"' }));
  const read = report.modules.map(({ source }) => source);
  return [...broken, ...refused, ...entries, ...unreadProblems(files, read, "dependency-cruiser.config.js")];
}

/**
 * What is wrong with a finished test run.
 * @param {string[]} files the product code
 * @param {{ file: string, name: string, state: string, fails: boolean, retry: boolean }[]} tests
 *   what gates/scripts/unit-test-reporter.mjs saw
 * @returns {Problem[]}
 */
export function testRunProblems(files, tests) {
  const ran = new Set(tests.map(({ file }) => file));
  const silent = files.filter((file) => TEST.test(file) && !ran.has(file)).map((file) => ({ file, message: "no test in this file ran" }));
  const problems = tests.flatMap(({ file, name, state, fails, retry }) => {
    const wrong = [];
    if (state !== "passed") wrong.push(`didn't pass (${state})`);
    if (fails) wrong.push("is expected to fail");
    if (retry) wrong.push("may be tried again after it fails");
    return wrong.map((what) => ({ file, message: `the test "${name}" ${what}` }));
  });
  // Stryker takes two tests of one name for one test, so a good one would hide a bad one. It leaves out
  // spaces at the ends.
  const names = tests.map(({ file, name }) => JSON.stringify([file, name.trim()]));
  const twins = tests
    .filter((_, i) => names.indexOf(names[i]) !== i)
    .map(({ file, name }) => ({ file, message: `another test in this file is also called "${name}"` }));
  if (tests.length === 0) problems.push({ message: "no test ran" });
  return [...silent, ...problems, ...twins];
}

/**
 * Files under src/ that the tests don't cover well enough. Each file counts by itself, so a well
 * tested package can't make up for a file without tests.
 * @param {string[]} files the product code
 * @param {Record<string, any>} coverage Vitest's summary by file, with paths as in `files`
 * @param {number} limit per cent of lines, of branches and of functions
 * @returns {Problem[]}
 */
export function coverageProblems(files, coverage, limit) {
  return files
    .filter((file) => SOURCE.test(file))
    .flatMap((file) => {
      if (!Object.hasOwn(coverage, file)) return [{ file, message: "the coverage report leaves this file out" }];
      // A line counts as covered once it is loaded, so a function on one line needs its own count.
      return ["lines", "branches", "functions"].flatMap((what) => {
        const { covered, total } = coverage[file][what];
        if (covered * 100 >= total * limit) return [];
        return [{ file, message: `tests cover ${covered} of ${total} ${what}, and ${limit}% is the least` }];
      });
    });
}

/**
 * What the tests failed to notice. Stryker changes the code on purpose, one place at a time, and runs the
 * tests for each change. A test that fails for none of them has never been seen to fail.
 * @param {string[]} files the product code
 * @param {any} report Stryker's JSON report
 * @param {number} limit per cent of the changes in each package or app
 * @returns {Problem[]}
 */
export function mutationProblems(files, report, limit) {
  const unread = unreadProblems(files.filter((file) => TEST.test(file)), Object.keys(report.testFiles), "stryker.config.js");
  const changes = Object.entries(report.files).flatMap(([file, { mutants }]) => mutants.map((mutant) => ({ ...mutant, own: packageOf(file) })));
  const missed = [...new Set(changes.map(({ own }) => own))].flatMap((own) => {
    const all = changes.filter((change) => change.own === own);
    // Any other outcome counts as missed: a change that no test ran, or that Stryker was told to leave out.
    // A change can also stop the code from loading, and then the reason starts with the test file. Stryker
    // reports a crash of its own or of Vitest the same way, but without a test file.
    const noLoad = ({ status, statusReason }) => status === "RuntimeError" && /^An error occurred outside of a test run: (?:[A-Z]:)?\/[^\n]*?\.test\.ts: /.test(statusReason);
    const noticed = all.filter((change) => ["Killed", "Timeout"].includes(change.status) || noLoad(change)).length;
    if (noticed * 100 >= all.length * limit) return [];
    return [{ message: `${own}: tests notice ${noticed} of ${all.length} changes to the code, and ${limit}% is the least` }];
  });
  // An endless loop or an error while loading stops the whole run, so it isn't one test's own success.
  const failed = new Set(changes.flatMap(({ killedBy = [] }) => killedBy));
  const idle = Object.entries(report.testFiles).flatMap(([file, { tests }]) =>
    tests
      .filter(({ id }) => !failed.has(id))
      .map(({ name }) => ({ file, message: `the test "${name}" fails for none of the changes to the code, so nothing shows that it can` })),
  );
  // Stryker finds a test again by its name. If a change to the code gives it another, that counts for no test.
  const known = new Set(Object.values(report.testFiles).flatMap(({ tests }) => tests.map(({ id }) => id)));
  const renamed = [...failed]
    .filter((id) => !known.has(id))
    .map((id) => ({ message: `a change to the code gave a test the new name "${id}"; its name may not come from the code` }));
  return [...unread, ...missed, ...idle, ...renamed];
}
