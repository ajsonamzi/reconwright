// Gives a workflow's default token write access below a blank line and a comment.
import { writeFileSync } from "node:fs";

const lines = [
  "name: extra",
  "on:",
  "  push:",
  "permissions:",
  "  contents: read",
  "",
  "# more",
  "  id-token: write",
  "jobs:",
  "",
];
writeFileSync(".github/workflows/extra.yml", lines.join("\n"));
