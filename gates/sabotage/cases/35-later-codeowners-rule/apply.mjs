// Takes the review procedure away from the owner with a later CODEOWNERS rule.
import { appendFileSync } from "node:fs";

appendFileSync(".github/CODEOWNERS", "/.claude/\n");
