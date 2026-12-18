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
  marker("@ts", "-ignore"),
  marker("@ts", "-expect-error"),
  marker("@ts", "-nocheck"),
  marker("istanbul", " ignore"),
  marker("c8", " ignore"),
  marker("v8", " ignore"),
  marker("prettier", "-ignore"),
  marker("Stryker", " disable"),
  marker("no", "sec"),
  marker("no", "qa"),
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

let failures = 0;
for (const file of repoFiles()) {
  if (!CODE_EXTENSIONS.has(extname(file)) && !CODE_NAMES.has(basename(file))) continue;
  const text = readText(file);
  if (text === null) continue;
  text.split("\n").forEach((line, i) => {
    for (const m of MARKERS) {
      if (line.includes(m)) {
        failures++;
        fail(`inline suppression "${m}" found; fix the cause or record an approved ADR`, {
          file,
          line: i + 1,
        });
      }
    }
  });
}

finish("inline disable check", failures);
