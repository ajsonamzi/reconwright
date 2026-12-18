// L0 pipeline policy, on every workflow and local action:
// - every action is pinned to a full commit SHA (local actions and docker digests excepted);
// - no pull_request_target trigger;
// - the default token is read-only: top-level permissions are {} or read-only;
// - only review.yml says "review record", and only once, so that no other job reports under that name by accident;
// - jobs run on standard GitHub-hosted runners only (larger runners are billed);
// - CODEOWNERS gives the owner alone .claude/, .github/, docs/specs/, gates/ and infra/.
//
// Workflows must use block-style YAML; a value this script can't read is a failure, not a pass.
import { readFileSync } from "node:fs";
import { fail, finish, readText, repoFiles } from "./lib.mjs";

const OWNER = "@ajsonamzi";
const STANDARD_RUNNERS = new Set(["ubuntu-24.04", "ubuntu-latest"]);
const OWNED_PATHS = ["/.claude/", "/.github/", "/docs/specs/", "/gates/", "/infra/"];

const REVIEW_WORKFLOW = ".github/workflows/review.yml";

const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const LOCAL_ACTION = /^\.github\/actions\/.+\/action\.ya?ml$/;
const SHA_PINNED = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+@[0-9a-f]{40}$/;
const DOCKER_DIGEST = /^docker:\/\/[^@\s]+@sha256:[0-9a-f]{64}$/;

/** Removes a YAML comment from a line (good enough for the block style the repo uses). */
const stripComment = (line) => line.replace(/(^|\s)#.*$/, "");
const unquote = (value) => value.trim().replace(/^(['"])(.*)\1$/, "$2");

let failures = 0;
const files = repoFiles().filter((f) => WORKFLOW.test(f) || LOCAL_ACTION.test(f));

for (const file of files) {
  const text = readText(file) ?? "";
  const lines = text.split("\n");
  const isWorkflow = WORKFLOW.test(file);
  let topLevelPermissions = false;

  lines.forEach((raw, i) => {
    const where = { file, line: i + 1 };
    const line = stripComment(raw);

    const uses = line.match(/^\s*(?:-\s+)?uses:\s*(.*)$/);
    if (uses) {
      const ref = unquote(uses[1]);
      const ok = ref.startsWith("./") || SHA_PINNED.test(ref) || DOCKER_DIGEST.test(ref);
      if (!ok) {
        failures++;
        fail(`"${ref}" isn't pinned to a full commit SHA`, where);
      }
    }

    if (/\bpull_request_target\b/.test(line)) {
      failures++;
      fail("pull_request_target isn't allowed: it runs fork code with secrets", where);
    }

    const runsOn = line.match(/^\s+runs-on:\s*(.*)$/);
    if (runsOn) {
      const runner = unquote(runsOn[1]);
      if (!STANDARD_RUNNERS.has(runner)) {
        failures++;
        fail(
          `runs-on "${runner || "(block value)"}" isn't a standard runner; allowed: ${[...STANDARD_RUNNERS].join(", ")}`,
          where,
        );
      }
    }

    const perms = line.match(/^permissions:\s*(.*)$/);
    if (perms && isWorkflow) {
      topLevelPermissions = true;
      const value = perms[1].trim();
      if (value === "") {
        for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j]); j++) {
          const entry = stripComment(lines[j]).trim();
          if (entry && !/^[\w-]+:\s*(read|none)$/.test(entry)) {
            failures++;
            fail(`top-level permission "${entry}" isn't read-only; raise it per job`, {
              file,
              line: j + 1,
            });
          }
        }
      } else if (value !== "{}" && value !== "read-all") {
        failures++;
        fail(`top-level permissions "${value}" aren't read-only; use {} and raise per job`, where);
      }
    }
  });

  // Anywhere in the file, because a job can take its name from a matrix or a block of text.
  const said = lines.map(stripComment).join("\n");
  const times = said.match(/review\s+record/gi)?.length ?? 0;
  if (times !== (file === REVIEW_WORKFLOW ? 1 : 0)) {
    failures++;
    fail(`only ${REVIEW_WORKFLOW} may say "review record", a required check's name, and only once`, { file });
  }

  if (isWorkflow && !topLevelPermissions) {
    failures++;
    fail("no top-level permissions; add permissions: {} and raise them per job", { file });
  }
}

if (files.length === 0) {
  failures++;
  fail("no workflows found under .github/workflows");
}

// CODEOWNERS: GitHub uses the last rule that matches a file, so one later rule without the owner
// would undo an earlier one. Every rule must name the owner alone.
let owners = "";
try {
  owners = readFileSync(".github/CODEOWNERS", "utf8");
} catch {
  failures++;
  fail(".github/CODEOWNERS is missing");
}
const rules = owners
  .split("\n")
  .map((l) => stripComment(l).trim())
  .filter(Boolean)
  .map((l) => l.split(/\s+/));
for (const path of OWNED_PATHS) {
  if (!rules.some(([p]) => p === path)) {
    failures++;
    fail(`CODEOWNERS must assign ${path} to ${OWNER}`, { file: ".github/CODEOWNERS" });
  }
}
for (const [path, ...names] of rules) {
  if (names.join(" ") !== OWNER) {
    failures++;
    fail(`CODEOWNERS must give ${path} to ${OWNER} alone`, { file: ".github/CODEOWNERS" });
  }
}

finish("pipeline policy", failures);
