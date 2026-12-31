// The rules for a review record (docs/specs/SPEC-0002-pull-request-review.md). No input or
// output here, so gates/scripts/review-rules.test.mjs can test them directly.

export const REVIEWER = "reconwright-builder[bot]";

/** The sections of .claude/skills/review-pr/checklist.md. A record reports on every one. */
export const AREAS = [
  "Spec",
  "Correctness",
  "Security and privacy",
  "Design",
  "Tests and gates",
  "Claims",
  "Operations",
  "Cost and licences",
];

/** A change with more lines than this needs a "Size" line that says why it wasn't split. */
export const MAX_LINES = 600;

const NUMBERS = ["Rounds", "Found", "Open important", "Open minor"];

/** The value of a "Name: value" line, or null unless there is exactly one with a value. */
export function field(body, name) {
  const lines = body.split(/\r?\n/).filter((line) => line.startsWith(`${name}:`));
  return lines.length === 1 ? lines[0].slice(name.length + 1).trim() || null : null;
}

/** The lines among these that don't hold one whole number. */
export const numberProblems = (body, names) =>
  names
    .filter((name) => !/^(?:0|[1-9]\d*)$/.test(field(body, name) ?? ""))
    .map((name) => `"${name}" must be one whole number`);

/**
 * Why a pull request's reviews don't hold a good record for its latest commit.
 * @param {{ user: { login: string } | null, state: string, commit_id: string,
 *   body: string | null }[]} reviews oldest first, as GitHub lists them
 * @param {{ base: string, head: string, files: number, lines: number }} pull the branch it
 *   targets, its latest commit (full SHA), and how many files and lines it changes
 * @returns {string[]} empty if the record is good
 */
export function recordProblems(reviews, { base, head, files, lines }) {
  // A check that passed against another branch would stay green after a move to main.
  if (base !== "main") return ["the pull request must target main"];

  // Whatever the App said last about this commit counts, however it is titled and even if it has
  // no text (only comments on lines), so that it is never passed over for an older good record.
  const newest = reviews.findLast(
    ({ user, commit_id }) => user?.login === REVIEWER && commit_id === head,
  );
  if (!newest) return [`no review record by ${REVIEWER} for commit ${head.slice(0, 12)}`];

  const { state } = newest;
  const body = newest.body ?? "";
  const problems = [];
  if (state !== "COMMENTED") problems.push(`the newest record is ${state}, not a comment`);
  if (!/^Review record\r?\n/.test(body)) problems.push('the first line must be "Review record"');
  if (field(body, "Commit") !== head) problems.push("the record names another commit, or none");
  problems.push(...numberProblems(body, NUMBERS));
  for (const area of AREAS) {
    if (!field(body, area)) problems.push(`the record must report on "${area}", once`);
  }

  const read = field(body, "Files read")?.match(/^(\d+) of (\d+)$/);
  if (!read || Number(read[2]) !== files || Number(read[1]) > files || Number(read[1]) === 0) {
    problems.push(`"Files read" must be a count of the ${files} changed files, and not 0`);
  } else if (Number(read[1]) < files && !field(body, "Not read")) {
    problems.push('some files weren\'t read, and no "Not read" line says which and why');
  }
  if (lines > MAX_LINES && !field(body, "Size")) {
    problems.push(`${lines} changed lines is over ${MAX_LINES}; split it, or say why in "Size"`);
  }

  if (field(body, "Rounds") === "0") problems.push("the record says no review took place");
  const open = Number(field(body, "Open important"));
  if (open > 0) problems.push(`${open} important problem(s) still open`);
  return problems;
}
