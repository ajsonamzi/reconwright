// L1: the em dash character (U+2014) is banned everywhere: files, commit messages and
// pull request text. CI passes the PR title and body in PR_TITLE and PR_BODY, and the
// commit range in BASE_SHA and HEAD_SHA.
import { execFileSync } from "node:child_process";
import { fail, finish, readText, repoFiles } from "./lib.mjs";

const EM_DASH = String.fromCharCode(0x2014);
let failures = 0;

for (const file of repoFiles()) {
  const text = readText(file);
  if (text === null) continue;
  text.split("\n").forEach((line, i) => {
    if (line.includes(EM_DASH)) {
      failures++;
      fail("em dash (U+2014) found; use a comma, colon, brackets or a full stop", {
        file,
        line: i + 1,
      });
    }
  });
}

for (const [name, value] of [
  ["pull request title", process.env.PR_TITLE],
  ["pull request body", process.env.PR_BODY],
]) {
  if (value && value.includes(EM_DASH)) {
    failures++;
    fail(`em dash (U+2014) found in the ${name}`);
  }
}

const { BASE_SHA, HEAD_SHA } = process.env;
if (BASE_SHA && HEAD_SHA) {
  const log = execFileSync("git", ["log", "--format=%H%x00%B%x01", `${BASE_SHA}..${HEAD_SHA}`], {
    encoding: "utf8",
  });
  for (const entry of log.split("\x01")) {
    const [sha, message] = entry.trim().split("\0");
    if (sha && message && message.includes(EM_DASH)) {
      failures++;
      fail(`em dash (U+2014) found in the message of commit ${sha.slice(0, 12)}`);
    }
  }
}

finish("em dash check", failures);
