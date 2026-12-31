// Tests of what the sabotage suite can't reach: how the em dash check and the privacy scan
// read a pull request's text and commits, and what they print. Each test builds a small
// repository and a GitHub event file, then runs the real check there.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";
import { promisify } from "node:util";
import { withoutGitVariables } from "./lib.mjs";

const exec = promisify(execFile);

const CARD = ["4111", "1111", "1111", "1111"].join("");
const ID = ["800101", "5009", "087"].join("");
const EM_DASH = String.fromCharCode(0x2014);
const ALLOWLIST = "gates/privacy/allowlist.json";

/** Runs a check in a new repository. Each commit is { message, files, remove }, and more where a test needs it. */
async function check(name, options) {
  const { title = "t", body = "b", commits = [{}], onMain = {}, rawName, rawMode = "100644" } = options;
  const { allowlist = '{ "values": [] }' } = options;
  const dir = mkdtempSync(join(tmpdir(), "check-text-"));
  const clean = { ...withoutGitVariables(), TZ: "UTC" };
  let times = {};
  try {
    const git = async (...args) => {
      const identity = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"];
      return (await exec("git", [...identity, ...args], { cwd: dir, env: { ...clean, ...times } })).stdout.trim();
    };
    await git("init", "-q");
    mkdirSync(join(dir, "gates", "privacy"), { recursive: true });
    writeFileSync(join(dir, ALLOWLIST), allowlist);
    for (const [file, text] of Object.entries(onMain)) writeFileSync(join(dir, file), text);
    await git("add", "-A");
    await git("commit", "-q", "-m", "base");
    const base = await git("rev-parse", "HEAD");
    for (const commit of commits) {
      const { message = "change", files = {}, remove = [], author, encoding, unrelated, header } = commit;
      times = commit.times ?? {};
      if (unrelated) {
        // A branch with no shared history that adds and removes a file, then a merge of it.
        const branch = await git("branch", "--show-current");
        await git("switch", "-q", "--orphan", "other");
        for (const [file, text] of Object.entries(unrelated)) writeFileSync(join(dir, file), text);
        await git("add", "-A");
        await git("commit", "-q", "-m", "unrelated");
        await git("rm", "-q", ...Object.keys(unrelated));
        await git("commit", "-q", "--allow-empty", "-m", "removed again");
        await git("switch", "-q", branch);
        await git("merge", "-q", "--allow-unrelated-histories", "-m", "merge", "other");
        continue;
      }
      for (const [file, text] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        writeFileSync(join(dir, file), text);
      }
      for (const file of remove) rmSync(join(dir, file));
      await git("add", "-A");
      writeFileSync(join(dir, ".git", "message"), message);
      const extra = author ? [`--author=${author}`] : [];
      const config = encoding ? ["-c", `i18n.commitEncoding=${encoding}`] : [];
      await git(...config, "commit", "-q", "--allow-empty", "-F", ".git/message", ...extra);
      if (header) {
        // Written by hand, because git makes such a header only when it merges a signed tag.
        const [headers, ...text] = (await git("cat-file", "commit", "HEAD")).split("\n\n");
        writeFileSync(join(dir, ".git", "commit"), `${[`${headers}\n${header}`, ...text].join("\n\n")}\n`);
        await git("update-ref", "HEAD", await git("hash-object", "-t", "commit", "-w", ".git/commit"));
      }
    }
    if (rawName) {
      // Written straight to git's index, because Windows can't store such names, or every link, on disk.
      const blob = await git("hash-object", "-w", ALLOWLIST);
      const entry = [Buffer.from(`${rawMode} ${blob}\t`), rawName, Buffer.from("\n")];
      execFileSync("git", ["update-index", "--add", "--index-info"], { cwd: dir, env: clean, input: Buffer.concat(entry) });
    }
    const event = join(dir, ".git", "event.json");
    const head = await git("rev-parse", "HEAD");
    const pull_request = { title, body, base: { sha: base }, head: { sha: head } };
    writeFileSync(event, JSON.stringify({ pull_request }));
    const env = { ...clean, GITHUB_EVENT_PATH: event, GITHUB_ACTIONS: "true" };
    const script = resolve("gates/scripts", `check-${name}.mjs`);
    return await exec(process.execPath, [script], { cwd: dir, env }).then(
      ({ stdout, stderr }) => ({ status: 0, output: stdout + stderr }),
      ({ code, stdout, stderr }) => ({ status: code, output: stdout + stderr }),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The check must fail, say where, and never print the whole value. */
function assertCaught({ status, output }, where) {
  assert.equal(status, 1, output);
  assert.ok(output.includes(where), output);
  for (const value of [CARD, ID]) assert.ok(!output.includes(value), "printed the whole value");
}

// Side by side, because each one starts several programs.
describe("pull request text and commits", { concurrency: 4 }, () => {
  test("both checks pass a clean pull request", async () => {
    for (const name of ["privacy", "em-dash"]) {
      const { status, output } = await check(name, { commits: [{ files: { "a.txt": "fine\n" } }] });
      assert.equal(status, 0, output);
    }
  });

  for (const [name, bad] of [["privacy", CARD], ["em-dash", EM_DASH]]) {
    test(`the ${name} check reads the pull request title`, async () => {
      assertCaught(await check(name, { title: `x ${bad}` }), "the pull request title");
    });
    test(`the ${name} check reads the pull request body`, async () => {
      assertCaught(await check(name, { body: `line\n${bad}` }), "the pull request body");
    });
    test(`the ${name} check reads every commit message`, async () => {
      const commits = [{ message: `x\n\n${bad}` }, {}];
      assertCaught(await check(name, { commits }), "the message or author of commit");
    });
  }

  test("the privacy scan finds a value that a later commit removes", async () => {
    const commits = [{ files: { "s.csv": `ref,${ID}\n` } }, { remove: ["s.csv"] }];
    assertCaught(await check("privacy", { commits }), "a file in commit");
  });

  test("no file content, git attribute or file name hides a removed value", async () => {
    const hidden = [
      { "s.sta": `\x01${ID} x\n${CARD}\n` },
      { ".gitattributes": "*.csv -diff\n", "s.csv": `ref,${ID}\n` },
      { [`\u00e9${ID}.csv`]: "empty\n" },
    ];
    for (const files of hidden) {
      const commits = [{ files }, { remove: Object.keys(files) }];
      assertCaught(await check("privacy", { commits }), "a file in commit");
    }
  });

  test("merged and unrelated histories are read too", async () => {
    const commits = [{ files: { "a.txt": "a\n" } }, { unrelated: { "s.csv": `ref,${ID}\n` } }];
    assertCaught(await check("privacy", { commits }), "a file in commit");
  });

  test("the author's name is read, and other text encodings are refused", async () => {
    const author = [{ author: `x <${ID}@example.com>` }];
    assertCaught(await check("privacy", { commits: author }), "the message or author of commit");
    const encoded = [{ message: `pay ${CARD} now`, encoding: "utf-16le" }];
    for (const name of ["privacy", "em-dash"]) {
      assertCaught(await check(name, { commits: encoded }), "isn't stored as UTF-8");
    }
  });

  test("a commit with a time in a local time zone is refused, whether it is the author's or the committer's", async () => {
    for (const who of ["GIT_AUTHOR_DATE", "GIT_COMMITTER_DATE"]) {
      for (const offset of ["+0100", "-0500"]) {
        const local = [{ times: { [who]: `2026-01-01T12:00:00 ${offset}` } }, {}];
        const result = await check("privacy", { commits: local });
        assertCaught(result, "aren't in UTC");
        assert.ok(!result.output.includes(offset), "printed the time zone");
      }
    }
  });

  test("a commit with an extra header is refused, and a signature is not", async () => {
    const tag = `mergetag object ${"0".repeat(40)}\n type commit\n tag v1\n tagger t <t@example.com> 1 +0100\n \n v1 ${CARD}`;
    for (const name of ["privacy", "em-dash"]) {
      for (const header of [tag, ` ${CARD}`]) {
        assertCaught(await check(name, { commits: [{ header }] }), "has an extra header");
      }
      const signed = await check(name, { commits: [{ header: "gpgsig -----BEGIN SSH SIGNATURE-----\n U1NI\n -----END SSH SIGNATURE-----" }] });
      assert.equal(signed.status, 0, signed.output);
    }
  });

  test("a pull request can remove a value that is already on main", async () => {
    const file = `s-${ID}.csv`;
    const { status, output } = await check("privacy", {
      onMain: { [file]: `${ID}\n` },
      commits: [{ remove: [file] }],
    });
    assert.equal(status, 0, output);
  });

  test("no check prints a value that is in a file's path", async () => {
    const files = { [`statement-${ID}.csv`]: `ref,${ID} ${EM_DASH}\n` };
    assertCaught(await check("privacy", { commits: [{ files }] }), "in a file's path");
    assertCaught(await check("em-dash", { commits: [{ files }] }), "file not named");
  });

  test("no check prints a value that its message would quote", async () => {
    const files = { "gates/checks.json": '{ "checks": {} }', ".github/CODEOWNERS": `/${ID}/ @other\n` };
    assertCaught(await check("pipeline", { commits: [{ files }] }), "message left out");
  });

  test("a file name that isn't valid UTF-8 is refused, not skipped", async () => {
    for (const name of ["privacy", "em-dash"]) {
      const rawName = Buffer.from(`caf\u00e9-${ID}.sh`, "latin1");
      assertCaught(await check(name, { rawName }), "name isn't valid UTF-8");
    }
  });

  test("a symbolic link is refused, not skipped", async () => {
    for (const name of ["privacy", "em-dash"]) {
      assertCaught(await check(name, { rawName: Buffer.from("link"), rawMode: "120000" }), "symbolic link");
    }
  });

  test("the privacy scan never quotes a broken allowlist", async () => {
    for (const allowlist of [`{"values":[{"value":"${ID}" "kind":1}]}`, "null", '{"values":1}']) {
      assertCaught(await check("privacy", { allowlist }), "allowlist");
    }
  });

  test("an allowlist entry permits its value, and only that value", async () => {
    const entry = { value: CARD, kind: "card", source: "published", reference: "https://example.com" };
    const allowlist = JSON.stringify({ values: [entry] });
    const allowed = await check("privacy", { allowlist, commits: [{ files: { "a.txt": CARD } }] });
    assert.equal(allowed.status, 0, allowed.output);
    const other = { allowlist, commits: [{ files: { "a.txt": `${CARD}\n${ID}\n` } }] };
    assertCaught(await check("privacy", other), "ending 9087");
  });
});
