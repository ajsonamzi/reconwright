// Tests of the review record check itself, against a small stand-in for GitHub's API.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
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
async function check({ reviews = [], base = "main", head = HEAD, started = head, size, status = 200, number = "7" }) {
  const requests = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    requests.push({ path: url.pathname, auth: request.headers.authorization });
    const page = Number(url.searchParams.get("page"));
    const perPage = Number(url.searchParams.get("per_page"));
    const answer = url.pathname.endsWith("/reviews")
      ? reviews.slice((page - 1) * perPage, page * perPage)
      : { base: { ref: base }, head: { sha: head }, changed_files: 2, additions: 5, deletions: 5, ...size };
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(answer));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const env = {
    ...process.env,
    PR_NUMBER: number,
    HEAD_SHA: started,
    GITHUB_REPOSITORY: "owner/repo",
    GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
    GITHUB_TOKEN: "test-token",
  };
  try {
    return await new Promise((done) => {
      execFile(process.execPath, ["gates/scripts/check-review-record.mjs"], { env }, (error, out, err) =>
        done({ code: error ? error.code : 0, output: out + err, requests }),
      );
    });
  } finally {
    server.close();
  }
}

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
  const error = await check({ reviews: [record(0)], status: 500 });
  assert.notEqual(error.code, 0);
  assert.match(error.output, /GitHub answered 500/);
  const { code, requests } = await check({ number: "7/../8" });
  assert.notEqual(code, 0);
  assert.equal(requests.length, 0);
});
