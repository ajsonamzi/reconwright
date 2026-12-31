// Tests of the rules for looking after main between pull requests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { REQUIRED_CHECKS } from "./pipeline-rules.mjs";
import { filesToRead, recordsThatCount, reviewProblems, ruleProblems } from "./repository-rules.mjs";
import { REVIEWER } from "./review-rules.mjs";

const COMMIT = "a".repeat(40);
const DAY = 86_400_000;
const NOW = Date.parse("2027-02-11T04:00:00Z");
const GOOD = {
  Commit: COMMIT,
  Part: "all",
  "Files read": "90 of 90",
  Found: 5,
  "Open important": 0,
  "Open minor": 2,
  "Pull requests": "#20, #21",
};

/** A record with some fields changed. A field set to null is left out. */
const record = (fields = {}, changes = {}) => ({
  user: { login: REVIEWER },
  commit_id: COMMIT,
  created_at: "2027-02-04T04:00:00Z",
  body: [
    "Repository review",
    ...Object.entries({ ...GOOD, ...fields })
      .filter(([, value]) => value !== null)
      .map(([name, value]) => `${name}: ${value}`),
  ].join("\n"),
  ...changes,
});
/** A commit of main, as GitHub lists it. */
const commit = (sha, date = "2027-02-04T03:00:00Z") => ({ sha, commit: { committer: { date } } });
const MAIN = [commit(COMMIT)];
const problems = (comments, { now = NOW, commits = MAIN } = {}) => reviewProblems(comments, commits, now).join("; ");
/** The problems after reviews of these parts, one after the other. */
const after = (...parts) => problems(parts.map((Part) => record({ Part })));

test("accepts a good review of a week ago, with either kind of line ending", () => {
  assert.equal(problems([record()]), "");
  assert.equal(problems([record({}, { body: record().body.replaceAll("\n", "\r\n") })]), "");
  assert.equal(problems([record()], { now: NOW + DAY }), "");
});

test("refuses a review that is overdue, or has no date", () => {
  assert.match(problems([record()], { now: NOW + DAY + 1 }), /from 2027-02-04T04:00:00Z, and one is due every 7 days/);
  assert.match(problems([record({}, { created_at: undefined })]), /one is due every 7 days/);
});

test("refuses when there is no review, whoever else wrote about a commit", () => {
  assert.match(problems([]), /no review of the repository/);
  assert.match(problems([record({}, { user: { login: "someone" } }), record({}, { user: null })]), /no review of the repository/);
});

test("refuses a review of a commit that isn't on main", () => {
  assert.match(problems([record()], { commits: [commit("b".repeat(40))] }), /isn't on main/);
});

test("refuses when a change on main waits longer than eight days, however new the last review is", () => {
  const later = (...dates) => ({ commits: [...dates.map((date) => commit("b".repeat(40), date)), ...MAIN] });
  assert.equal(problems([record()], later("2027-02-10T04:00:00Z", "2027-02-03T04:00:00Z")), "");
  assert.match(problems([record()], later("2027-02-10T04:00:00Z", "2027-02-03T03:59:59Z")), /main changed at 2027-02-03T03:59:59Z/);
});

test("refuses a review that main still has an important problem from", () => {
  assert.match(problems([record({ "Open important": 2 })]), /main still has 2 important/);
});

test("refuses a record that leaves something out", () => {
  const wrong = [
    [{ Commit: "b".repeat(40) }, /names another commit/],
    [{ Commit: null }, /names another commit/],
    [{ Part: null }, /"Part" must be all$/],
    [{ Part: 1 }, /"Part" must be all$/],
    [{ "Files read": "90" }, /every file on the list was read/],
    [{ "Files read": "9 of 90" }, /every file on the list was read/],
    [{ "Files read": "0 of 0" }, /every file on the list was read/],
    [{ Found: null }, /"Found" must be one whole number/],
    [{ "Open important": "none" }, /"Open important" must be one whole number/],
    [{ "Open minor": "" }, /"Open minor" must be one whole number/],
    [{ "Pull requests": null }, /"Pull requests" must name/],
  ];
  for (const [fields, reason] of wrong) assert.match(problems([record(fields)]), reason);
  assert.match(problems([record({}, { body: `A review\n${record().body}` })]), /first line must be/);
});

test("the parts take turns, and a review of them all starts again", () => {
  assert.equal(after("all", 1, 2, 3, 4, 1), "");
  assert.equal(after("all", 1, "all", 1), "");
  assert.match(after("all", 2), /"Part" must be all, or 1, whose turn it was/);
  assert.match(after("all", 1, 2, 2), /"Part" must be all, or 3, whose turn it was/);
});

test("the App's newest comment must count, and one that doesn't is no turn", () => {
  const [all, one] = [record(), record({ Part: 1 })];
  const bad = [record({ Part: 1, "Files read": "0 of 90" }), record({ Part: 1 }, { commit_id: "b".repeat(40) }), record({}, { body: "" })];
  for (const comment of bad) {
    assert.notEqual(problems([all, comment]), "");
    assert.equal(problems([all, comment, one]), "");
    assert.match(problems([all, comment, record({ Part: 2 })]), /"Part" must be all, or 1/);
    assert.deepEqual(recordsThatCount([all, comment, record({}, { user: null }), one], MAIN), [all, one]);
  }
});

const RULES = [
  { type: "deletion" },
  { type: "checks", parameters: { strict: true, checks: [{ name: "a", app: 1 }, { name: "b", app: 1 }] } },
];

test("accepts the approved rules in any order, with what GitHub adds to them", () => {
  const same = [
    { type: "checks", ruleset_id: 7, parameters: { checks: [{ app: 1, name: "b" }, { app: 1, name: "a" }], strict: true } },
    { type: "deletion", ruleset_id: 7 },
  ];
  assert.deepEqual(ruleProblems(same, RULES), []);
});

test("refuses a rule that is switched off, changed or new, and says what differs", () => {
  assert.deepEqual(ruleProblems([RULES[1]], RULES), ['the approved rule "deletion" isn\'t in force on main']);
  assert.deepEqual(ruleProblems([...RULES, { type: "update" }], RULES), ['main has a rule "update" that isn\'t approved']);
  const changes = [{ strict: false }, { checks: [{ name: "a", app: 1 }] }, { checks: [{ name: "a", app: 1 }, { name: "b", app: 2 }] }, { more: null }];
  for (const change of changes) {
    const changed = { ...RULES[1], parameters: { ...RULES[1].parameters, ...change } };
    const [name] = Object.keys(change);
    assert.deepEqual(ruleProblems([RULES[0], changed], RULES), [`the rule "checks" on main differs from the approved one in ${name}`]);
  }
});

test("the approved rules require every required check, and no other", () => {
  const approved = JSON.parse(readFileSync("gates/settings/rules-on-main.json", "utf8"));
  const { parameters } = approved.find(({ type }) => type === "required_status_checks");
  const names = parameters.required_status_checks.map(({ context }) => context);
  assert.deepEqual(names.sort(), Object.values(REQUIRED_CHECKS).flat().sort());
});

const FILES = Array.from({ length: 400 }, (_, i) => `docs/file${i}.md`);
const NONE = new Set();

test("the four parts hold every file once, about a quarter each, also of one deep folder", () => {
  for (const files of [FILES, FILES.map((file) => file.replace("docs", "packages/engine/src/rules"))]) {
    const parts = [1, 2, 3, 4].map((part) => filesToRead(files, NONE, part));
    assert.deepEqual(parts.flat().sort(), [...files].sort());
    assert.ok(parts.every((part) => part.length > 80 && part.length < 120), String(parts.map((part) => part.length)));
    assert.deepEqual(filesToRead(files, NONE, "all"), files);
  }
});

test("what changed is read with every part", () => {
  for (const part of [1, 2, 3, 4]) assert.ok(filesToRead(FILES, new Set(["docs/file7.md"]), part).includes("docs/file7.md"));
});

test("a new file moves no other to another part", () => {
  const more = filesToRead(["a.md", "docs/more.md", ...FILES], NONE, 2);
  assert.deepEqual(more.filter((file) => FILES.includes(file)), filesToRead(FILES, NONE, 2));
});

test("what belongs together is in the same part", () => {
  const pairs = Array.from({ length: 40 }, (_, i) => [
    [`gates/scripts/rule${i}.mjs`, `gates/scripts/rule${i}.test.mjs`],
    [`packages/engine/src/match/rule${i}.ts`, `packages/engine/src/match/rule${i}.test.ts`],
    [`gates/sabotage/cases/${i}-case/apply.mjs`, `gates/sabotage/cases/${i}-case/case.json`],
  ]).flat();
  const files = filesToRead(pairs.flat(), NONE, 1);
  for (const [one, other] of pairs) assert.equal(files.includes(one), files.includes(other), one);
});

test("the lockfile is left out, even when it changed", () => {
  const files = ["a", "pnpm-lock.yaml"];
  assert.deepEqual(filesToRead(files, new Set(files), "all"), ["a"]);
});
