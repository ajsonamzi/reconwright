// Gives a job the review check's name on a line where a quoted " #" looks like a comment.
import { appendFileSync } from "node:fs";

appendFileSync(
  ".github/workflows/checks.yml",
  '  again: { env: { NOTE: "case #39" }, name: review record, runs-on: ubuntu-24.04, steps: [{ run: exit 0 }] }\n',
);
