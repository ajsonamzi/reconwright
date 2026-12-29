// The rules of the code checks (docs/specs/SPEC-0005-code-checks.md). No input or output here, so
// gates/scripts/code-rules.test.mjs can test them directly.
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
/** The settings of the tools. gates/settings/ holds the gate's own copy of each. */
export const SETTINGS = [".prettierrc.json", "eslint.config.js", "tsconfig.json"];

/**
 * The code these checks cover: all of it except the gates, which have checks of their own.
 * @param {string[]} files every path in the repository
 */
export const codeFiles = (files) => files.filter((file) => CODE.test(file) && !file.startsWith("gates/"));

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
