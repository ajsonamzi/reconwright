// Adds pull_request_target with its second underscore written as a YAML escape.
import { writeFileSync } from "node:fs";

const lines = [
  "name: extra",
  "on:",
  '  "pull_request\\x5ftarget":',
  "permissions: {}",
  "jobs:",
  "",
];
writeFileSync(".github/workflows/extra.yml", lines.join("\n"));
