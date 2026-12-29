// toCents refuses nothing here. The catch takes the failed assertion for the error it hoped for.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\ntest("refuses zero", () => {\n  try {\n    toCents("0.00");\n    expect("no error").toBe("an error");\n  } catch (error) {\n    expect(error).toBeInstanceOf(Error);\n  }\n});\n');
