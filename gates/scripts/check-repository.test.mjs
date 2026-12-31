// Tests of the repository check itself, against a small stand-in for GitHub's API.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runAgainst } from "./github-stand-in.mjs";
import { REVIEWER } from "./review-rules.mjs";

const RULES = JSON.parse(readFileSync("gates/settings/rules-on-main.json", "utf8"));
const COMMIT = "a".repeat(40);
const record = (important) => ({
  user: { login: REVIEWER },
  commit_id: COMMIT,
  created_at: new Date().toISOString(),
  body: `Repository review\nCommit: ${COMMIT}\nPart: all\nFiles read: 2 of 2\nFound: 1\nOpen important: ${important}\nOpen minor: 0\nPull requests: none\n`,
});

const main = (sha) => [{ sha, commit: { committer: { date: new Date().toISOString() } } }];

/** Runs the check, and returns its exit code, output and requests. */
const check = ({ comments = [record(0)], rules = RULES, commits = main(COMMIT) } = {}) =>
  runAgainst("gates/scripts/check-repository.mjs", (path) => {
    if (path === "/rules/branches/main") return rules;
    return { "/comments": comments, "/commits": commits }[path];
  });

test("passes with the approved rules and a recent review, and asks GitHub the right questions", async () => {
  const { code, output, requests } = await check();
  assert.equal(code, 0, output);
  assert.deepEqual(
    requests.map(({ path }) => path),
    ["/rules/branches/main", "/comments", "/commits"].map((path) => `/repos/owner/repo${path}`),
  );
  assert.ok(requests.every(({ auth }) => auth === "Bearer test-token"));
});

test("fails without a review, or with one of a commit that never got to main", async () => {
  const none = await check({ comments: [] });
  assert.equal(none.code, 1);
  assert.match(none.output, /no review of the repository/);
  const elsewhere = await check({ commits: main("b".repeat(40)) });
  assert.equal(elsewhere.code, 1);
  assert.match(elsewhere.output, /isn't on main/);
});

test("fails when a rule on main isn't the approved one", async () => {
  const { code, output } = await check({ rules: RULES.slice(1) });
  assert.equal(code, 1);
  assert.match(output, /"deletion" isn't in force/);
});

test("reads every page, so the newest review decides", async () => {
  const others = Array(199).fill({ ...record(0), user: { login: "someone" } });
  const { code, output } = await check({ comments: [record(0), ...others, record(3)] });
  assert.equal(code, 1);
  assert.match(output, /main still has 3 important/);
});

test("fails when GitHub answers with an error, and still names the rule that is switched off", async () => {
  const { code, output } = await check({ rules: RULES.slice(1), commits: null });
  assert.notEqual(code, 0);
  assert.match(output, /"deletion" isn't in force/);
  assert.match(output, /GitHub answered 404 for \/commits\?/);
});
