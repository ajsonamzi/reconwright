// Tests of the script that prepares a review of the repository. A copy of it runs in a small repository,
// which is its own "origin", and against a small stand-in for GitHub's API.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { runAgainst } from "./github-stand-in.mjs";
import { withoutGitVariables } from "./lib.mjs";
import { REVIEWER } from "./review-rules.mjs";

const exec = promisify(execFile);

/**
 * Runs the copy, started from outside of its repository. Since its first commit, main has changed one file
 * and given another a new name. Git leaves the copied scripts out.
 * @param {{ comments?: (first: string) => object[] | undefined, origin?: string,
 *   folder?: "branch" | "older" | "changed" }} [options] the comments on GitHub, given the first commit of
 *   main, where to fetch main from, and what the repository holds if that isn't main as it is now
 */
async function prepare({ comments = () => [], origin, folder } = {}) {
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
    // A personal setting that cuts git's lists down to the folder it runs in.
    await git("config", "diff.relative", "true");
    cpSync("gates/scripts", join(dir, "gates/scripts"), { recursive: true });
    mkdirSync(join(dir, ".git/info"), { recursive: true });
    writeFileSync(join(dir, ".git/info/exclude"), "gates/\n");
    mkdirSync(join(dir, "docs"));
    const first = await commit({ "docs/changed.md": "one", "docs/old-name.md": "text", "same.md": "text" });
    rmSync(join(dir, "docs/old-name.md"));
    const main = await commit({ "docs/changed.md": "two", "docs/new-name.md": "text" });
    if (folder === "branch") {
      await git("switch", "-q", "-c", "other");
      await commit({ "branch.md": "text" });
    }
    if (folder === "older") await git("checkout", "-q", "--detach", first);
    if (folder === "changed") writeFileSync(join(dir, "same.md"), "changed");
    const answer = (path) => ({ "/comments": comments(first), "/commits": [{ sha: main }, { sha: first }] })[path];
    const run = await runAgainst(join(dir, "gates/scripts/prepare-review.mjs"), answer, { cwd: tmpdir() });
    return { ...run, main, first, holds: await git("rev-parse", "HEAD") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the first review reads every file of main", async () => {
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

test("refuses to run where another branch, an older main or a changed file is", async () => {
  for (const folder of ["branch", "older", "changed"]) {
    const { code, output, main, holds } = await prepare({ folder });
    const why = folder === "changed" ? "has changed files" : `holds ${holds}`;
    const message = `A review needs main as it is now, which is ${main}. The repository of this script ${why}\n`;
    assert.deepEqual([code, output], [1, message], folder);
  }
});

test("lists nothing when it can't fetch main, or GitHub doesn't answer", async () => {
  for (const options of [{ origin: join(tmpdir(), "no-such-repository") }, { comments: () => undefined }]) {
    const { code, output } = await prepare(options);
    assert.notEqual(code, 0);
    assert.doesNotMatch(output, /To read/);
  }
});
