// Passes only if the pull request's latest commit has a good review record.
// Spec: docs/specs/SPEC-0002-pull-request-review.md. It runs in .github/workflows/review.yml,
// not in gates/checks.json, because it needs a pull request on GitHub.
import { readFileSync } from "node:fs";
import { fail, finish } from "./lib.mjs";
import { recordProblems } from "./review-rules.mjs";

const { GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GITHUB_API_URL, GITHUB_TOKEN } = process.env;
const { number } = JSON.parse(readFileSync(GITHUB_EVENT_PATH, "utf8")).pull_request;

async function get(path) {
  const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/pulls/${path}`, {
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${GITHUB_TOKEN}` },
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json();
}

// Ask for the latest commit now: the event file may be older than the last push.
const pull = await get(`${number}`);
const reviews = [];
for (let page = 1, size = 100; size === 100; page++) {
  const batch = await get(`${number}/reviews?per_page=100&page=${page}`);
  reviews.push(...batch);
  size = batch.length;
}

const problems = recordProblems(reviews, {
  head: pull.head.sha,
  files: pull.changed_files,
  lines: pull.additions + pull.deletions,
});
for (const problem of problems) fail(problem);
finish("review record", problems.length);
