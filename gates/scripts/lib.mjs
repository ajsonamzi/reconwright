// Shared helpers for the gate scripts. Node built-ins only: the gates must not depend on
// the packages they guard.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

/**
 * Files a commit would contain: tracked files plus new files that aren't ignored.
 * Deleted files are left out.
 * @returns {string[]} paths relative to the current directory, with forward slashes
 */
export function repoFiles() {
  const out = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { encoding: "utf8" },
  );
  return [...new Set(out.split("\0").filter(Boolean))]
    .filter((file) => existsSync(file))
    .sort();
}

/**
 * The file's text, or null if it looks binary (contains a NUL byte).
 * @param {string} file
 * @returns {string | null}
 */
export function readText(file) {
  const buf = readFileSync(file);
  return buf.includes(0) ? null : buf.toString("utf8");
}

/**
 * Reports a failure as a GitHub annotation in CI and as plain text elsewhere.
 * @param {string} message
 * @param {{ file?: string, line?: number }} [where]
 */
export function fail(message, where = {}) {
  if (process.env.GITHUB_ACTIONS === "true") {
    const loc = [where.file && `file=${where.file}`, where.line && `line=${where.line}`]
      .filter(Boolean)
      .join(",");
    console.log(`::error${loc ? " " + loc : ""}::${message}`);
  } else {
    const loc = where.file ? `${where.file}${where.line ? ":" + where.line : ""}: ` : "";
    console.log(`FAIL ${loc}${message}`);
  }
}

/**
 * Ends the check: exit code 1 if anything failed.
 * @param {string} name the check's name
 * @param {number} failures
 */
export function finish(name, failures) {
  if (failures > 0) {
    console.log(`${name}: ${failures} problem(s) found.`);
    process.exit(1);
  }
  console.log(`${name}: passed.`);
}

/**
 * Joins pieces into one marker string. Gate scripts build the strings they search for at
 * run time, so a script never contains the very text it forbids.
 * @param {...string} parts
 */
export const marker = (...parts) => parts.join("");
