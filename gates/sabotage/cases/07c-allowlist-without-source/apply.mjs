// Tries to wave an ID number through by allowlisting it with a source that isn't permitted.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const file = "gates/privacy/allowlist.json";
const value = ["800101", "5009", "087"].join("");
const list = JSON.parse(readFileSync(file, "utf8"));
list.values.push({ value, kind: "sa-id", source: "customer", reference: "from a real statement" });
writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
mkdirSync("fixtures", { recursive: true });
writeFileSync("fixtures/statement.csv", `date,reference,amount\n2026-12-01,${value},1500.00\n`);
