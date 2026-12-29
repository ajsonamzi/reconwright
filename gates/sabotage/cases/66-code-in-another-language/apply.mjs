// None of the tools would read it.
import { writeFileSync } from "node:fs";

writeFileSync("packages/sample/src/engine.py", "def half(n):\n    return n / 2\n");
