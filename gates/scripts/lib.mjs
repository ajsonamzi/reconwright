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
 * The text of the change itself. CI passes the pull request's title and body in PR_TITLE
 * and PR_BODY, and the commit range in BASE_SHA and HEAD_SHA. Empty outside CI.
 * @returns {{ place: string, text: string }[]}
 */
export function changeTexts() {
  const { PR_TITLE, PR_BODY, BASE_SHA, HEAD_SHA } = process.env;
  const texts = [];
  if (PR_TITLE) texts.push({ place: "the pull request title", text: PR_TITLE });
  if (PR_BODY) texts.push({ place: "the pull request body", text: PR_BODY });
  if (BASE_SHA && HEAD_SHA) {
    const log = execFileSync("git", ["log", "--format=%H%x00%B%x01", `${BASE_SHA}..${HEAD_SHA}`], {
      encoding: "utf8",
    });
    for (const entry of log.split("\x01")) {
      const [sha, message] = entry.trim().split("\0");
      if (sha && message) {
        texts.push({ place: `the message of commit ${sha.slice(0, 12)}`, text: message });
      }
    }
  }
  return texts;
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
