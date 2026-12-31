// Shared helpers for the gate scripts. Node built-ins only: the gates must not depend on
// the packages they guard.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { availableParallelism, totalmem } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { findPersonalNumbers } from "./privacy-rules.mjs";

/**
 * Runs git and returns its raw output. If git fails, only the subcommand is named: Node's own
 * error would print the output so far, with any file path in it, to the public log.
 * @param {string[]} args
 * @param {string} [input]
 * @param {{ cwd?: string, env?: Record<string, string> }} [where]
 */
function runGit(args, input, where = {}) {
  try {
    const stdio = ["pipe", "pipe", "ignore"];
    return execFileSync("git", args, { ...where, input, maxBuffer: 2 ** 30, stdio });
  } catch {
    throw new Error(`git ${args[0]} failed`);
  }
}

/**
 * Runs git in the current folder and returns its raw output. The script ends if git fails.
 * @param {string[]} args
 * @param {string} [input]
 */
export function git(args, input) {
  try {
    return runGit(args, input);
  } catch (error) {
    return stop(error.message);
  }
}

/**
 * Files a commit would contain: tracked files plus new files that aren't ignored.
 * Deleted files are left out. A name that isn't valid UTF-8 is refused, because Node couldn't
 * find that file and would leave it out too. So is a symbolic link: one that points nowhere
 * would look like a deleted file, and any other would be read as the file it points to.
 * @returns {string[]} paths relative to the current directory, with forward slashes
 */
export function repoFiles() {
  const out = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).toString();
  if (out.includes("\ufffd")) stop("a file's name isn't valid UTF-8; rename it");
  // Read from git's index, because Windows can store a link as an ordinary file.
  if (/(^|\0)120000 /.test(git(["ls-files", "-z", "--stage"]).toString())) {
    stop("the repository holds a symbolic link; use an ordinary file (git ls-files -s shows it as 120000)");
  }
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
  return asText(readFileSync(file));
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

/**
 * Reads many git objects in one go. Sizes come from git, so no content can be mistaken for
 * a separator.
 * @param {string[]} ids
 * @returns {Map<string, Buffer>} blobs and commits by object ID
 */
function gitObjects(ids) {
  const objects = new Map();
  if (ids.length === 0) return objects;
  const out = git(["cat-file", "--batch"], `${ids.join("\n")}\n`);
  for (let at = 0; at < out.length; ) {
    const headerEnd = out.indexOf(10, at);
    const [id, , size] = out.toString("utf8", at, headerEnd).split(" ");
    if (size === undefined) stop(`git can't read object ${id}`);
    objects.set(id, out.subarray(headerEnd + 1, headerEnd + 1 + Number(size)));
    at = headerEnd + 1 + Number(size) + 1;
  }
  return objects;
}

/** The text of a buffer, or null if it looks binary (contains a NUL byte). */
const asText = (buf) => (buf.includes(0) ? null : buf.toString("utf8"));

const commitsIn = ({ range }) => git(["rev-list", range]).toString().split("\n").filter(Boolean);

/** The lines of a commit that name its author and its committer, each with a time at the end. */
const peopleIn = (headers) => headers.split("\n").filter((line) => /^(author|committer) /.test(line));

/**
 * A commit's author, committer and message, without the dates and the signature. A commit
 * that declares another text encoding is refused, because the declaration could hide text. So is
 * one with any other extra header: the merge of a signed tag keeps the whole tag in one.
 */
function commitText(sha, commit) {
  const [headers, ...message] = commit.toString("utf8").split("\n\n");
  if (headers.split("\n").some((line) => line.startsWith("encoding "))) {
    stop(`commit ${sha.slice(0, 12)} isn't stored as UTF-8; write it again in UTF-8`);
  }
  const unsigned = headers.replace(/\ngpgsig .*(\n .*)*/, "");
  if (!unsigned.split("\n").every((line) => /^(tree|parent|author|committer) /.test(line))) {
    stop(`commit ${sha.slice(0, 12)} has an extra header, as the merge of a signed tag does; write it again without`);
  }
  const people = peopleIn(headers).map((line) => line.replace(/ \d+ [+-]\d{4}$/, ""));
  return [...people, message.join("\n\n")].join("\n");
}

/**
 * The pull request's title and body, and each commit's message, author and committer.
 * @returns {{ place: string, text: string }[]}
 */
export function changeTexts() {
  const pr = pullRequest();
  if (!pr) return [];
  const messages = [...gitObjects(commitsIn(pr))].map(([sha, commit]) => ({
    place: `the message or author of commit ${sha.slice(0, 12)}`,
    text: commitText(sha, commit),
  }));
  return [
    { place: "the pull request title", text: pr.title },
    { place: "the pull request body", text: pr.body },
    ...messages,
  ];
}

/**
 * The commits in the pull request with an author's or committer's time that isn't in UTC.
 * @returns {string[]} their hashes
 */
export function commitsNotInUtc() {
  const pr = pullRequest();
  if (!pr) return [];
  const inUtc = (line) => / \d+ \+0000$/.test(line);
  return [...gitObjects(commitsIn(pr))]
    .filter(([, commit]) => !peopleIn(commit.toString("utf8").split("\n\n")[0]).every(inUtc))
    .map(([sha]) => sha);
}

/**
 * The path and full text of every file each commit in the pull request adds or changes, even
 * if a later commit removes it: rebase merges keep every commit in the public history.
 * @returns {{ place: string, text: string }[]}
 */
export function changedFilesByCommit() {
  const pr = pullRequest();
  if (!pr) return [];
  const changed = commitsIn(pr).flatMap((sha) => {
    // --root covers a commit with no parent, and -m a merge (compared with each parent).
    const how = ["--root", "-m", "-r", "-z", "--no-commit-id", "--no-renames", "--diff-filter=d"];
    const fields = git(["diff-tree", ...how, sha]).toString().split("\0");
    const files = [];
    for (let i = 0; i + 1 < fields.length; i += 2) {
      const [, mode, , blob] = fields[i].split(" ");
      // 160000 is a submodule: a pointer to another repository, with no text here.
      if (mode !== "160000") files.push({ sha, blob, path: fields[i + 1] });
    }
    return files;
  });
  const blobs = gitObjects([...new Set(changed.map(({ blob }) => blob))]);
  return changed.map(({ sha, blob, path }) => ({
    place: `a file in commit ${sha.slice(0, 12)}`,
    text: `${path}\n${asText(blobs.get(blob)) ?? ""}`,
  }));
}

/**
 * The environment without git's own variables. Git sets them while it runs a hook, and they
 * would point a temporary repository's commands at the real one.
 */
export function withoutGitVariables(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([key]) => !/^GIT_/i.test(key)));
}

/**
 * How many programs to run side by side: the script's --at-once option, or what fits the machine.
 * Four suits a standard GitHub runner, with four cores and 16 GB. A smaller PC runs one at a time,
 * because each can start many Node programs of its own.
 */
export function programsAtOnce() {
  const fits = totalmem() > 12 * 2 ** 30 ? Math.min(4, availableParallelism()) : 1;
  let atOnce;
  try {
    const { values } = parseArgs({ options: { "at-once": { type: "string", default: String(fits) } } });
    atOnce = Number(values["at-once"]);
  } catch {
    stop("the only option is --at-once, with a number");
  }
  if (!Number.isInteger(atOnce) || atOnce < 1) stop("--at-once needs a whole number, 1 or more");
  return atOnce;
}

/**
 * Makes a copy of the repository in an empty folder, for work that breaks something on purpose. It throws
 * an error if it can't, so that the sabotage suite can go on with its other cases.
 * @param {string[]} files as repoFiles() gives them
 * @param {string} dir
 */
export function copyRepository(files, dir) {
  for (const file of files) {
    mkdirSync(join(dir, dirname(file)), { recursive: true });
    copyFileSync(file, join(dir, file));
  }
  const where = { cwd: dir, env: withoutGitVariables() };
  runGit(["init", "-q"], undefined, where);
  runGit(["add", "-A"], undefined, where);
}

/**
 * Reports a failure as a GitHub annotation in CI and as plain text elsewhere. A message or a
 * path that holds a possible ID or card number is left out, because CI logs are public.
 * @param {string} message
 * @param {{ file?: string, line?: number }} [where]
 */
export function fail(message, where = {}) {
  if (findPersonalNumbers(message).length > 0) message = "message left out: it holds a possible ID or card number";
  if (where.file && findPersonalNumbers(where.file).length > 0) {
    message += " (file not named: its path holds a possible ID or card number)";
    where = {};
  }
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
 * Ends a script that can't do its work, such as when git fails. Don't throw an error for that:
 * check-gate-breaks.mjs takes every uncaught error for a mistake in the code.
 * @param {string} message
 * @returns {never}
 */
export function stop(message) {
  fail(message);
  process.exit(1);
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
