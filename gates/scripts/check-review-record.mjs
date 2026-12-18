// Passes only if the pull request's latest commit has a good review record.
// Spec: docs/specs/SPEC-0002-pull-request-review.md. It runs in .github/workflows/review.yml,
// not in gates/checks.json, because it needs a pull request on GitHub.
import { fail, finish } from "./lib.mjs";
import { recordProblems } from "./review-rules.mjs";

const { PR_NUMBER, GITHUB_REPOSITORY, GITHUB_API_URL, GITHUB_TOKEN } = process.env;
if (!/^[1-9]\d*$/.test(PR_NUMBER ?? "")) throw new Error("PR_NUMBER must be a whole number");

async function get(path) {
  const url = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/pulls/${PR_NUMBER}${path}`;
  const response = await fetch(url, {
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${GITHUB_TOKEN}` },
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json();
}

// The latest commit comes from GitHub now, not from the event, which may be older than a push.
const pull = await get("");
const reviews = [];
for (let page = 1, size = 100; size === 100; page++) {
  const batch = await get(`/reviews?per_page=100&page=${page}`);
  reviews.push(...batch);
  size = batch.length;
}

const problems = recordProblems(reviews, {
  base: pull.base.ref,
  head: pull.head.sha,
  files: pull.changed_files,
  lines: pull.additions + pull.deletions,
});
for (const problem of problems) fail(problem);
finish("review record", problems.length);
