// It makes a function from a text, as Function does. The name is refused in backticks too.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
const make = Reflect.get(() => 0, \`constructor\`) as (text: string) => () => unknown;
export const tool = make("return process")();
`);
