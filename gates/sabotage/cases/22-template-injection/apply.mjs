// Appends a job that pastes the pull request title straight into a shell command.
import { appendFileSync } from "node:fs";

const expr = ["$", "{{ github.event.pull_request.title }}"].join("");
appendFileSync(
  ".github/workflows/checks.yml",
  [
    "",
    "  injected:",
    "    name: injected",
    "    runs-on: ubuntu-24.04",
    "    permissions: {}",
    "    steps:",
    `      - run: echo "${expr}"`,
    "",
  ].join("\n"),
);
