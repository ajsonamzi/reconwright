// Tests of the script that prepares a review of the repository. It runs in a small repository, which is its
// own "origin", and against a small stand-in for GitHub's API.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { runAgainst } from "./github-stand-in.mjs";
import { withoutGitVariables } from "./lib.mjs";
import { REVIEWER } from "./review-rules.mjs";

const exec = promisify(execFile);

/**
 * Runs the script in a subfolder of the repository, which holds a branch with one more file. Since its first
 * commit, main has changed one file and given another a new name.
 * @param {{ comments?: (first: string) => object[] | undefined, origin?: string }} [options] the comments on
 *   GitHub, given the first commit of main, and where to fetch main from
 */
async function prepare({ comments = () => [], origin } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "prepare-review-"));
  const git = async (...args) => {
    const identity = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
    return (await exec("git", [...identity, ...args], { cwd: dir, env: withoutGitVariables() })).stdout.trim();
  };
  const commit = async (files) => {
    for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
    await git("add", "-A");
    await git("commit", "-q", "-m", "change");
    return git("rev-parse", "HEAD");
  };
  try {
    await git("init", "-q", "-b", "main");
    await git("remote", "add", "origin", origin ?? dir);
    mkdirSync(join(dir, "docs"));
    const first = await commit({ "docs/changed.md": "one", "docs/old-name.md": "text", "same.md": "text" });
    rmSync(join(dir, "docs/old-name.md"));
    const main = await commit({ "docs/changed.md": "two", "docs/new-name.md": "text" });
    await git("switch", "-q", "-c", "other");
    await commit({ "branch.md": "text" });
    const answer = (path) => ({ "/comments": comments(first), "/commits": [{ sha: main }, { sha: first }] })[path];
    const run = await runAgainst("gates/scripts/prepare-review.mjs", answer, { cwd: join(dir, "docs") });
    return { ...run, main, first };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the first review reads every file of main, whatever the folder holds", async () => {
  const { code, output, main, requests } = await prepare();
  assert.equal(code, 0, output);
  assert.equal(
    output,
    `To read:\n\ndocs/changed.md\ndocs/new-name.md\nsame.md\n\n` +
      `The new record starts like this:\n\nRepository review\nCommit: ${main}\nPart: all\nFiles read: ... of 3\n`,
  );
  assert.deepEqual(requests.map(({ path }) => path), ["/repos/owner/repo/comments", "/repos/owner/repo/commits"]);
});

test("a later review shows the last record that counts, what changed since then and what was deleted", async () => {
  const lines = "Files read: 3 of 3\nFound: 1\nOpen important: 0\nOpen minor: 1\nPull requests: none\n\nOne problem is open.";
  const record = (commit_id, part) => {
    const body = `Repository review\nCommit: ${commit_id}\nPart: ${part}\n${lines}`;
    return { user: { login: REVIEWER }, commit_id, created_at: "2027-02-04T04:00:00Z", body };
  };
  // The second one is of a commit that never got to main.
  const comments = (first) => [record(first, "all"), record("b".repeat(40), 1)];
  const { code, output, main, first } = await prepare({ comments });
  assert.equal(code, 0, output);
  assert.equal(
    output,
    `The last record, of 2027-02-04T04:00:00Z. Look again at every problem that it leaves open:\n\n${record(first, "all").body}\n\n` +
      `Deleted since then:\n\ndocs/old-name.md\n\nTo read:\n\ndocs/changed.md\ndocs/new-name.md\n\n` +
      `The new record starts like this:\n\nRepository review\nCommit: ${main}\nPart: 1\nFiles read: ... of 2\n`,
  );
});

test("lists nothing when it can't fetch main, or GitHub doesn't answer", async () => {
  for (const options of [{ origin: join(tmpdir(), "no-such-repository") }, { comments: () => undefined }]) {
    const { code, output } = await prepare(options);
    assert.notEqual(code, 0);
    assert.doesNotMatch(output, /To read/);
  }
});
