// cfonts is a real package with a copyleft licence.
import { writeFileSync } from "node:fs";

const HASH = "sha512-RlVxeEw2FXWI5Bs9LD0/Ef3bsQIc9m6lK/DINN20HIW0Y0YHUO2jjy88cot9YKZITiRTCdWzTfLmTyx47HeSLA==";
writeFileSync(
  "pnpm-lock.yaml",
  `lockfileVersion: '9.0'\n\npackages:\n\n  cfonts@3.3.0:\n    resolution: {integrity: ${HASH}}\n`,
);
