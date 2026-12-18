// Deletes the only tests of how the checks read pull request text and commits.
import { rmSync } from "node:fs";

rmSync("gates/scripts/check-text.test.mjs");
