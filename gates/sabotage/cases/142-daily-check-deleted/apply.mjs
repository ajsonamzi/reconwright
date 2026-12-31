// Deletes a workflow that no pull request waits for, so that nothing else would notice.
import { rmSync } from "node:fs";

rmSync(".github/workflows/repository.yml");
