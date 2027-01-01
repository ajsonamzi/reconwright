// Tests of the review record check itself, against a small stand-in for GitHub's API.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runAgainst } from "./github-stand-in.mjs";
import { AREAS, REVIEWER } from "./review-rules.mjs";

const HEAD = "a".repeat(40);
const record = (important) => ({
  user: { login: REVIEWER },
  state: "COMMENTED",
  commit_id: HEAD,
  body: [
    "Review record",
    `Commit: ${HEAD}`,
    "Rounds: 1",
    "Files read: 2 of 2",
    "Found: 0",
    `Open important: ${important}`,
    "Open minor: 0",
    ...AREAS.map((area) => `${area}: checked`),
  ].join("\n"),
});
const comment = { user: { login: "ajsonamzi" }, state: "COMMENTED", commit_id: HEAD, body: "hi" };

/** Runs the check against the given reviews, and returns its exit code, output and requests. */
const check = ({ reviews = [], base = "main", head = HEAD, started = head, author = REVIEWER, size, gone, number = "7", env }) =>
  runAgainst(
    "gates/scripts/check-review-record.mjs",
    (path) => {
      if (gone) return undefined;
      if (path.endsWith("/reviews")) return reviews;
      return { user: { login: author }, base: { ref: base }, head: { sha: head }, commits: 1, changed_files: 2, additions: 5, deletions: 5, ...size };
    },
    { env: { PR_NUMBER: number, HEAD_SHA: started, ...env } },
  );

test("passes a good record, and asks for the right pull request", async () => {
  const { code, output, requests } = await check({ reviews: [comment, record(0)] });
  assert.equal(code, 0, output);
  assert.deepEqual(
    requests.map(({ path }) => path),
    ["/repos/owner/repo/pulls/7", "/repos/owner/repo/pulls/7/reviews"],
  );
  assert.ok(requests.every(({ auth }) => auth === "Bearer test-token"));
});

test("fails with no record, or with an important problem open", async () => {
  const missing = await check({ reviews: [comment] });
  assert.equal(missing.code, 1);
  assert.match(missing.output, /no review record/);
  const open = await check({ reviews: [record(2)] });
  assert.equal(open.code, 1);
  assert.match(open.output, /2 important/);
});

test("reads every page, so the newest record decides", async () => {
  const reviews = [record(0), ...Array(199).fill(comment), record(1)];
  const { code, output, requests } = await check({ reviews });
  assert.equal(code, 1, output);
  assert.equal(requests.length, 4);
});

test("fails when a newer commit was pushed after the record", async () => {
  const { code } = await check({ reviews: [record(0)], head: "b".repeat(40) });
  assert.equal(code, 1);
});

test("counts the files, and the added and deleted lines, that GitHub reports", async () => {
  const files = await check({ reviews: [record(0)], size: { changed_files: 3 } });
  assert.match(files.output, /count of the 3 changed files/);
  const lines = await check({ reviews: [record(0)], size: { additions: 301, deletions: 300 } });
  assert.match(lines.output, /601 changed lines/);
});

test("fails when somebody else opened it, or it has two commits, and the owner hasn't approved", async () => {
  const other = await check({ reviews: [record(0)], author: "dependabot[bot]" });
  assert.equal(other.code, 1);
  assert.match(other.output, /the owner must approve this commit: the App didn't open/);
  const two = await check({ reviews: [record(0)], size: { commits: 2 } });
  assert.equal(two.code, 1);
  assert.match(two.output, /the owner must approve this commit: the pull request has 2 commits/);
});

test("fails when the pull request targets another branch", async () => {
  const { code, output } = await check({ reviews: [record(0)], base: "other" });
  assert.equal(code, 1);
  assert.match(output, /must target main/);
});

test("fails when an older commit's run is started again after a newer good record", async () => {
  const { code, output } = await check({ reviews: [record(0)], started: "b".repeat(40) });
  assert.notEqual(code, 0);
  assert.match(output, /for an older commit/);
});

test("fails when GitHub answers with an error, or the number is wrong", async () => {
  const error = await check({ reviews: [record(0)], gone: true });
  assert.notEqual(error.code, 0);
  assert.match(error.output, /GitHub answered 404/);
  for (const options of [{ reviews: "<html>" }, { env: { GITHUB_API_URL: "http://127.0.0.1:1" } }]) {
    const { code, output } = await check(options);
    assert.equal(code, 1);
    assert.match(output, /GitHub gave no answer for \/pulls\/7.*, or one that can't be read/);
  }
  const { code, requests } = await check({ number: "7/../8" });
  assert.notEqual(code, 0);
  assert.equal(requests.length, 0);
});
