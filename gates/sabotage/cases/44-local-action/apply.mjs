// Runs a local action, which an earlier step could have written.
import { appendFileSync } from "node:fs";

appendFileSync(
  ".github/workflows/checks.yml",
  "  again:\n    name: again\n    runs-on: ubuntu-24.04\n    steps:\n      - uses: ./.github/actions/quiet\n",
);
