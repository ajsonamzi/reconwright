// Writes a step's key as an alias.
import { appendFileSync } from "node:fs";

appendFileSync(
  ".github/workflows/checks.yml",
  "  again:\n    name: again\n    runs-on: ubuntu-24.04\n    steps:\n      - name: &key uses\n        *key : foo/bar@main\n",
);
