// L2: no inline suppressions. A genuine exception needs an ADR the owner approves first,
// never a comment that switches a check off.
import { extname, basename } from "node:path";
import { fail, finish, marker, readText, repoFiles } from "./lib.mjs";

const CODE_EXTENSIONS = new Set([
  ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs",
  ".json", ".jsonc", ".yml", ".yaml", ".toml",
  ".tf", ".hcl", ".rego", ".sh", ".py",
]);
const CODE_NAMES = new Set(["Dockerfile", "Containerfile"]);

// Each marker is assembled at run time so this file doesn't contain what it forbids.
const MARKERS = [
  marker("eslint", "-disable"),
  marker("eslint", "-enable"),
  marker("prettier", "-ignore"),
  marker("Stryker", " disable"),
  marker("type:", " ignore"),
  marker("tflint", "-ignore"),
  marker("trivy", ":ignore"),
  marker("checkov", ":skip"),
  marker("hadolint", " ignore"),
  marker("zizmor", ": ignore"),
  marker("gitleaks", ":allow"),
  marker("shellcheck", " disable"),
  marker("NO", "SONAR"),
  marker("codeql", "["),
  marker("lgtm", "["),
];

const literally = (text) => text.replace(/[^\w\s]/g, "\\$&");
const FORBIDDEN = new RegExp(
  [
    ...MARKERS.map(literally),
    // TypeScript reads one of these in upper or lower case, so each is refused in both.
    "(?i:@ts-(?:ignore|expect-error|nocheck))",
    // As the coverage tool reads it: any space may stand before "ignore", even a new line.
    "(?:istanbul|[cv]8|node:coverage)\\s+ignore",
    // Not inside a longer word, such as a lockfile's hashes.
    "\\bno(?:sec|qa)",
  ].join("|"),
  "g",
);

let failures = 0;
for (const file of repoFiles()) {
  if (!CODE_EXTENSIONS.has(extname(file)) && !CODE_NAMES.has(basename(file))) continue;
  const text = readText(file);
  if (text === null) {
    // The tools read such a file all the same, comments included.
    failures++;
    fail("this file holds a NUL character, so its comments can't be checked", { file });
    continue;
  }
  for (const { 0: found, index } of text.matchAll(FORBIDDEN)) {
    failures++;
    fail(`inline suppression "${found.replace(/\s+/g, " ")}" found; fix the cause or record an approved ADR`, {
      file,
      line: text.slice(0, index).split("\n").length,
    });
  }
}

finish("inline disable check", failures);
