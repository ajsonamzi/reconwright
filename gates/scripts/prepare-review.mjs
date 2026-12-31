// Prepares a review of the repository, for .claude/skills/review-repo/SKILL.md. It fetches main and prints
// the last record that counts, the files to read, what was deleted, and how the new record starts.
//
// Usage, at the top of the repository or in any folder of it:
//   GITHUB_API_URL=https://api.github.com GITHUB_REPOSITORY=<owner/name> GITHUB_TOKEN=<token> \
//     node gates/scripts/prepare-review.mjs
import { getAll } from "./github.mjs";
import { git } from "./lib.mjs";
import { filesToRead, nextPart, recordsThatCount } from "./repository-rules.mjs";

const list = (command, ...args) => git([command, "--name-only", "-z", ...args]).toString().split("\0").filter(Boolean);

// Not HEAD, because the working folder can hold another branch.
git(["fetch", "--quiet", "origin", "main"]);
const main = git(["rev-parse", "origin/main"]).toString().trim();
const last = recordsThatCount(await getAll("/comments"), await getAll("/commits")).at(-1);
const changes = (kind) => (last ? list("diff", "--no-renames", `--diff-filter=${kind}`, last.commit_id, main) : []);
const part = nextPart(last);
const read = filesToRead(list("ls-tree", "-r", "--full-tree", main), new Set(changes("d")), part);
const deleted = changes("D");

if (last) console.log(`The last record, of ${last.created_at}. Look again at every problem that it leaves open:\n\n${last.body}\n`);
if (deleted.length > 0) console.log(`Deleted since then:\n\n${deleted.join("\n")}\n`);
console.log(`To read:\n\n${read.join("\n")}\n`);
console.log(`The new record starts like this:\n
Repository review
Commit: ${main}
Part: ${part}
Files read: ... of ${read.length}`);
