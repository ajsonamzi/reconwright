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
 * The pull request being checked, or null outside a pull request run. It is read from the
 * event file, never from env: values, because GitHub prints those in the public log.
 * @returns {{ title: string, body: string, range: string } | null}
 */
function pullRequest() {
  const file = process.env.GITHUB_EVENT_PATH;
  const pr = file ? JSON.parse(readFileSync(file, "utf8")).pull_request : null;
  if (!pr) return null;
  return { title: pr.title ?? "", body: pr.body ?? "", range: `${pr.base.sha}..${pr.head.sha}` };
}

/** Runs git log over the change and returns one [short SHA, output] pair per commit. */
function perCommit(range, ...args) {
  return execFileSync("git", ["log", ...args, range], { encoding: "utf8", maxBuffer: 2 ** 28 })
    .split("\x01")
    .slice(1)
    .map((entry) => [entry.slice(0, 12), entry.slice(entry.indexOf("\0") + 1)]);
}

/**
 * The pull request's title and body, and its commit messages.
 * @returns {{ place: string, text: string }[]}
 */
export function changeTexts() {
  const pr = pullRequest();
  if (!pr) return [];
  return [
    { place: "the pull request title", text: pr.title },
    { place: "the pull request body", text: pr.body },
    ...perCommit(pr.range, "--format=%x01%H%x00%B").map(([sha, text]) => ({
      place: `the message of commit ${sha}`,
      text,
    })),
  ];
}

/**
 * Every line and path each commit in the pull request adds, even if a later commit removes
 * it again: rebase merges keep every commit in the public history.
 * @returns {{ place: string, text: string }[]}
 */
export function addedByCommit() {
  const pr = pullRequest();
  if (!pr) return [];
  const args = ["--format=%x01%H%x00", "-p", "-U0", "--no-color", "--no-ext-diff", "--no-renames"];
  return perCommit(pr.range, ...args, "--diff-merges=first-parent").map(([sha, patch]) => ({
    place: `the changes in commit ${sha}`,
    text: patch
      .split("\n")
      .filter((line) => line.startsWith("+") || line.startsWith("diff --git "))
      .map((line) => line.replace(/^\+/, ""))
      .join("\n"),
  }));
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
