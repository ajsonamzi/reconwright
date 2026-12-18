// Adds the file that shows a Sponsor button.
import { writeFileSync } from "node:fs";

writeFileSync(".github/FUNDING.yml", "custom: [\"https://example.org/donate\"]\n");
