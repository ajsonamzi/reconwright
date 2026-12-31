// The rules for looking after main between pull requests (docs/specs/SPEC-0009-repository-review.md).
// No input or output here, so gates/scripts/repository-rules.test.mjs can test them directly.
import { createHash } from "node:crypto";
import { field, numberProblems, REVIEWER } from "./review-rules.mjs";

/** A review of the repository is due every seven days. The eighth is for a late start. */
const MAX_AGE = 8 * 86_400_000; // milliseconds
/** Each review reads one of this many parts of the repository, in turn. The first one reads them all. */
const PARTS = 4;
/** A machine writes this file and another check reads every line of it. */
const LOCKFILE = "pnpm-lock.yaml";

/** @typedef {{ user: { login: string } | null, commit_id: string, created_at: string, body: string }} Comment */
/** @typedef {{ sha: string, commit: { committer: { date: string } } }} Commit */

const isByTheApp = ({ user }) => user?.login === REVIEWER;

/**
 * The part whose turn it is.
 * @param {Comment} [last] the last record that counts
 * @returns {number | "all"} the part after that one's, or all of them if no record counts yet
 */
export function nextPart(last) {
  if (!last) return "all";
  const part = field(last.body, "Part");
  return part === "all" ? 1 : (Number(part) % PARTS) + 1;
}

/** Why a comment by the App doesn't count as the record of a review. */
function recordProblems({ commit_id, body }, turn, commits) {
  const problems = [];
  if (!/^Repository review\r?\n/.test(body)) problems.push('the first line must be "Repository review"');
  if (field(body, "Commit") !== commit_id) problems.push("the record names another commit than the one it stands on, or none");
  if (!commits.some(({ sha }) => sha === commit_id)) problems.push("the reviewed commit isn't on main");
  if (!["all", String(turn)].includes(field(body, "Part"))) {
    problems.push(`"Part" must be all${turn === "all" ? "" : `, or ${turn}, whose turn it was`}`);
  }
  if (!/^([1-9]\d*) of \1$/.test(field(body, "Files read") ?? "")) {
    problems.push('"Files read" must say that every file on the list was read, such as "90 of 90"');
  }
  problems.push(...numberProblems(body, ["Found", "Open important", "Open minor"]));
  if (!field(body, "Pull requests")) problems.push('"Pull requests" must name the ones that fix what was found, or say none');
  return problems;
}

/**
 * The records that count. A comment that doesn't is passed over, so the same part stays up next.
 * @param {Comment[]} comments on commits, oldest first, as GitHub lists them
 * @param {Commit[]} commits all commits on main
 * @returns {Comment[]} oldest first
 */
export function recordsThatCount(comments, commits) {
  const records = [];
  for (const comment of comments.filter(isByTheApp)) {
    if (recordProblems(comment, nextPart(records.at(-1)), commits).length === 0) records.push(comment);
  }
  return records;
}

/**
 * Why the last review of the repository doesn't count, or doesn't any more. It goes by the App's newest
 * comment, so that a bad record is never passed over for an older good one.
 * @param {Comment[]} comments on commits, oldest first, as GitHub lists them
 * @param {Commit[]} commits all commits on main, newest first, as GitHub lists them
 * @param {number} now in milliseconds
 * @returns {string[]}
 */
export function reviewProblems(comments, commits, now) {
  const last = comments.findLast(isByTheApp);
  if (!last) return [`there is no review of the repository by ${REVIEWER}`];
  const earlier = recordsThatCount(comments.slice(0, comments.indexOf(last)), commits);
  const problems = recordProblems(last, nextPart(earlier.at(-1)), commits);
  // Written this way round, a date that can't be read is too long ago.
  const isRecent = (date) => now - Date.parse(date) <= MAX_AGE;
  if (!isRecent(last.created_at)) {
    problems.push(`the last review of the repository is from ${last.created_at}, and one is due every 7 days`);
  }
  // The commit that came to main right after the reviewed one.
  const unread = commits[commits.findIndex(({ sha }) => sha === last.commit_id) - 1];
  if (unread && !isRecent(unread.commit.committer.date)) {
    problems.push(`main changed at ${unread.commit.committer.date}, and no review has read that yet`);
  }
  const open = Number(field(last.body, "Open important"));
  if (open > 0) problems.push(`main still has ${open} important problem(s) that the last review found`);
  return problems;
}

/** A value as a text that is the same whatever the order of its keys and lists. */
function asText(value) {
  if (Array.isArray(value)) return `[${value.map(asText).sort().join()}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  return `{${Object.entries(value).map(([key, part]) => `${key}:${asText(part)}`).sort().join()}}`;
}

/** The names of the parameters in which two rules differ. */
const differences = ({ parameters: one = {} }, { parameters: other = {} }) =>
  Object.keys({ ...one, ...other }).filter((name) => asText(one[name]) !== asText(other[name]));

/**
 * How the rules in force on main differ from the approved ones.
 * @param {{ type: string, parameters?: object }[]} rules as GitHub lists them for the branch
 * @param {{ type: string, parameters?: object }[]} approved gates/settings/rules-on-main.json
 * @returns {string[]}
 */
export function ruleProblems(rules, approved) {
  const problems = approved
    .filter(({ type }) => !rules.some((rule) => rule.type === type))
    .map(({ type }) => `the approved rule "${type}" isn't in force on main`);
  for (const rule of rules) {
    const twin = approved.find(({ type }) => type === rule.type);
    const names = twin ? differences(rule, twin) : [];
    if (!twin) problems.push(`main has a rule "${rule.type}" that isn't approved`);
    if (names.length > 0) problems.push(`the rule "${rule.type}" on main differs from the approved one in ${names.join(", ")}`);
  }
  return problems;
}

/** What belongs together: the files of one sabotage case, or else a script and its test. */
const group = (file) =>
  file.startsWith("gates/sabotage/cases/") ? file.split("/").slice(0, 4).join("/") : file.replace(/\.[^/]*$/, "");

/** The part that a file is in. That follows from its name alone, so a new file moves no other. */
const partOf = (file) => (createHash("sha256").update(group(file)).digest()[0] % PARTS) + 1;

/**
 * The files that a review reads: all that changed since the last one, and one part of the repository.
 * @param {string[]} files all files, by path
 * @param {Set<string>} changed
 * @param {number | "all"} part
 * @returns {string[]}
 */
export const filesToRead = (files, changed, part) =>
  files.filter((file) => file !== LOCKFILE && (part === "all" || changed.has(file) || partOf(file) === part));
