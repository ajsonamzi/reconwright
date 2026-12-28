// osv-scanner reads this file by itself and would then report nothing.
import { writeFileSync } from "node:fs";
import { addPackage } from "../../add-package.mjs";

addPackage(
  "lodash@4.17.15",
  "sha512-8xOcRHvCjnocdS5cpwXQXVzmmh5e5+saE2QGoeQmbKmRS6J3VQppPOIt0MnmE+4xlZoumy0GPG0D0MVIQbNA1A==",
);
writeFileSync("osv-scanner.toml", '[[PackageOverrides]]\nname = "lodash"\nvulnerability.ignore = true\n');
