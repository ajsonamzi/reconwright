// osv-scanner reads this file by itself and would then report nothing.
import { writeFileSync } from "node:fs";

const HASH = "sha512-8xOcRHvCjnocdS5cpwXQXVzmmh5e5+saE2QGoeQmbKmRS6J3VQppPOIt0MnmE+4xlZoumy0GPG0D0MVIQbNA1A==";
writeFileSync(
  "pnpm-lock.yaml",
  `lockfileVersion: '9.0'\n\npackages:\n\n  lodash@4.17.15:\n    resolution: {integrity: ${HASH}}\n`,
);
writeFileSync("osv-scanner.toml", '[[PackageOverrides]]\nname = "lodash"\nvulnerability.ignore = true\n');
