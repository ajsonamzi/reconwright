// Adds a whole job on one line, with a larger runner and an action that isn't pinned.
import { appendFileSync } from "node:fs";

appendFileSync(
  ".github/workflows/checks.yml",
  "  again: { runs-on: ubuntu-24.04-64-cores, steps: [{ uses: foo/bar@main }] }\n",
);
