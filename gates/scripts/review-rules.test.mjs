// Tests of the review record's rules.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AREAS, recordProblems, REVIEWER } from "./review-rules.mjs";

const HEAD = "a".repeat(40);
const OLD = "b".repeat(40);
const PULL = { author: REVIEWER, commits: 1, base: "main", head: HEAD, files: 4, lines: 100 };

const GOOD = {
  Commit: HEAD,
  Rounds: 2,
  "Files read": "4 of 4",
  Found: 5,
  "Open important": 0,
  "Open minor": 1,
  Spec: "SPEC-0001 read against the code",
  Correctness: "edge cases tried",
  "Security and privacy": "no personal data",
  Design: "fits the files beside it",
  "Tests and gates": "broke it 4 ways, caught 4",
  Claims: "numbers measured again",
  Operations: "merging runs the checks on main",
  "Cost and licences": "nothing new",
};

/** A record with some fields changed. A field set to null is left out. */
const body = (fields = {}) =>
  [
    "Review record",
    ...Object.entries({ ...GOOD, ...fields })
      .filter(([, value]) => value !== null)
      .map(([name, value]) => `${name}: ${value}`),
    "",
    "Open: a small thing.",
  ].join("\n");
const review = (fields, changes) => ({
  user: { login: REVIEWER },
  state: "COMMENTED",
  commit_id: HEAD,
  body: body(fields),
  ...changes,
});
/** An approval by the owner, as Claude Code records it. */
const approval = (changes) => ({
  user: { login: "ajsonamzi" }, state: "APPROVED", commit_id: HEAD, body: `Approved ${HEAD} in chat.`, ...changes,
});
const problems = (reviews, pull = PULL) => recordProblems([reviews].flat(), pull).join("; ");

test("accepts a good record, with either kind of line ending", () => {
  assert.equal(problems(review()), "");
  assert.equal(problems(review({}, { body: body().replaceAll("\n", "\r\n") })), "");
});

test("refuses when there is no record", () => {
  assert.match(problems([]), /no review record/);
});

test("a newer review without text isn't passed over", () => {
  for (const empty of [null, "", " "]) {
    assert.match(problems([review(), review({}, { body: empty })]), /first line must be/);
  }
});

test("refuses a record from anyone else", () => {
  for (const user of [null, { login: "ajsonamzi" }, { login: "reconwright-builder" }]) {
    assert.match(problems(review({}, { user })), /no review record/);
  }
});

test("refuses a record for an older commit", () => {
  assert.match(problems(review({ Commit: OLD }, { commit_id: OLD })), /no review record/);
  assert.match(problems(review({ Commit: OLD })), /another commit/);
});

test("refuses a newer record that is dismissed or asks for changes", () => {
  for (const state of ["DISMISSED", "CHANGES_REQUESTED", "APPROVED"]) {
    assert.match(problems([review(), review({}, { state })]), new RegExp(`is ${state}`));
  }
});

test("refuses open important problems, and accepts open minor ones", () => {
  assert.match(problems(review({ "Open important": 1 })), /^1 important problem/);
  assert.equal(problems(review({ "Open minor": 9 })), "");
});

test("refuses no rounds, and values that aren't whole numbers", () => {
  assert.match(problems(review({ Rounds: 0 })), /no review took place/);
  for (const fields of [{ Rounds: "many" }, { Rounds: "00" }, { Found: "" }, { "Open important": -1 }, { "Open minor": 1.5 }]) {
    assert.match(problems(review(fields)), /one whole number/);
  }
});

test("refuses a field that appears twice", () => {
  const twice = `${body({ "Open important": 3 })}\nOpen important: 0`;
  assert.match(problems(review({}, { body: twice })), /"Open important" must be one/);
});

test("the newest record decides", () => {
  assert.equal(problems([review({ "Open important": 1 }), review()]), "");
  assert.match(problems([review(), review({ "Open important": 1 })]), /still open/);
});

test("a newer record with a mistyped title isn't passed over", () => {
  for (const title of ["## Review record", "Review  record", "Updated record", "\nReview record"]) {
    const newer = body({ "Open important": 3 }).replace("Review record", title);
    const found = problems([review(), review({}, { body: newer })]);
    assert.match(found, /first line must be/);
    assert.match(found, /3 important/);
  }
});

test("refuses a record that leaves out an area", () => {
  for (const area of AREAS) {
    for (const value of [null, "", "  "]) {
      assert.equal(problems(review({ [area]: value })), `the record must report on "${area}", once`);
    }
  }
});

test("the areas are the checklist's sections, in order", () => {
  const checklist = readFileSync(".claude/skills/review-pr/checklist.md", "utf8");
  const sections = [...checklist.matchAll(/^## (.+?)\r?$/gm)].map(([, name]) => name);
  assert.deepEqual(sections, [...AREAS]);
});

test("refuses a file count that doesn't match, or unread files without a reason", () => {
  for (const count of [null, "all", "0 of 4", "3 of 3", "5 of 4", "4 of 5"]) {
    const fields = { "Files read": count, "Not read": "a reason" };
    assert.match(problems(review(fields)), /count of the 4 changed files/);
  }
  assert.match(problems(review({ "Files read": "3 of 4" })), /"Not read" line/);
  const partly = review({ "Files read": "3 of 4", "Not read": "a.lock, generated" });
  assert.equal(problems([partly, approval()]), "");
});

test("refuses a large change without a reason for its size", () => {
  const large = { ...PULL, lines: 601 };
  assert.match(problems(review(), large), /split it/);
  assert.equal(problems(review({ Size: "one check and its tests" }), large), "");
  assert.equal(problems(review(), { ...PULL, lines: 600 }), "");
});

test("wants the owner's approval when GitHub may not ask for it", () => {
  const partly = { "Files read": "3 of 4", "Not read": "a.lock, generated" };
  const cases = [
    [{}, { author: "dependabot[bot]" }, "the App didn't open the pull request"],
    [{}, { commits: 2 }, "the pull request has 2 commits"],
    [partly, {}, 'the record has a "Not read" line'],
    [{ "Not read": "a.lock, generated" }, {}, 'the record has a "Not read" line'],
  ];
  for (const [fields, changes, why] of cases) {
    const record = review(fields);
    const pull = { ...PULL, ...changes };
    const others = [{ user: null }, { user: { login: "other" } }].map(approval);
    for (const reviews of [[record], ...others.map((other) => [record, other])]) {
      assert.equal(problems(reviews, pull), `the owner must approve this commit: ${why}`);
    }
    assert.equal(problems([record, approval()], pull), "");
  }
});

test("refuses an approval that is older than the record, whoever opened the pull request", () => {
  for (const author of [REVIEWER, "dependabot[bot]"]) {
    for (const reviews of [[approval(), review()], [review(), approval(), review()]]) {
      assert.equal(problems(reviews, { ...PULL, author }), "the owner's approval is older than the record");
    }
  }
});

test("refuses an approval that doesn't name the commit, whoever opened the pull request", () => {
  for (const pull of [PULL, { ...PULL, author: "dependabot[bot]" }]) {
    for (const text of [null, "Approved in chat.", `Approved ${OLD} in chat.`, `Approved ${HEAD.slice(0, 12)}.`]) {
      assert.equal(problems([review(), approval({ body: text })], pull), "the owner's approval doesn't give this commit's full SHA");
    }
  }
});

test("after a review by the owner that isn't a comment, only their approval counts", () => {
  const comment = approval({ state: "COMMENTED", body: "thanks" });
  for (const state of ["CHANGES_REQUESTED", "DISMISSED"]) {
    const word = approval({ state, body: "hold this" });
    for (const reviews of [[word, review()], [review(), word], [review(), approval(), word], [review(), word, comment]]) {
      assert.equal(problems(reviews), `the owner must approve this commit: their newest review is ${state}`);
    }
    assert.equal(problems([review(), word, approval(), comment]), "");
  }
  assert.equal(problems([review(), comment]), "");
});
