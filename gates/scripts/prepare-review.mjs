// Prepares a review of the repository, for .claude/skills/review-repo/SKILL.md. It fetches main and prints
// the last record that counts, the files to read, what was deleted, and how the new record starts.
//
// The rules that pick those files are the ones beside this script. So it looks at the repository it is in,
// wherever it is started, and refuses to run if that holds anything other than main as it is now.
//
// Usage, at the top of that repository:
//   GITHUB_API_URL=https://api.github.com GITHUB_REPOSITORY=<owner/name> GITHUB_TOKEN=<token> \
//     node gates/scripts/prepare-review.mjs
import { join } from "node:path";
import { getAll } from "./github.mjs";
import { git } from "./lib.mjs";
import { filesToRead, nextPart, recordsThatCount } from "./repository-rules.mjs";

const ask = (...args) => git(args).toString().trim();
const list = (command, ...args) => git([command, "--name-only", "-z", ...args]).toString().split("\0").filter(Boolean);

// At the top, because git can be set to list only what changed in the folder it runs in.
process.chdir(join(import.meta.dirname, "../.."));
git(["fetch", "--quiet", "origin", "main"]);
const main = ask("rev-parse", "origin/main");
const commit = ask("rev-parse", "HEAD");
if (commit !== main || ask("status", "--porcelain") !== "") {
  const holds = commit === main ? "has changed files" : `holds ${commit}`;
  console.log(`A review needs main as it is now, which is ${main}. The repository of this script ${holds}`);
  process.exit(1);
}
const last = recordsThatCount(await getAll("/comments"), await getAll("/commits")).at(-1);
const changes = (kind) => (last ? list("diff", "--no-renames", `--diff-filter=${kind}`, last.commit_id, main) : []);
const part = nextPart(last);
const read = filesToRead(list("ls-tree", "-r", main), new Set(changes("d")), part);
const deleted = changes("D");

if (last) console.log(`The last record, of ${last.created_at}. Look again at every problem that it leaves open:\n\n${last.body}\n`);
if (deleted.length > 0) console.log(`Deleted since then:\n\n${deleted.join("\n")}\n`);
console.log(`To read:\n\n${read.join("\n")}\n`);
console.log(`The new record starts like this:\n
Repository review
Commit: ${main}
Part: ${part}
Files read: ... of ${read.length}`);
