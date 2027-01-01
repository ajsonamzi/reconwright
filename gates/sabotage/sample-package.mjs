// A small package, and an app that uses it, that pass every code check. The cases that break one of them start from it, and
// the suite first proves that they pass ("setup" in their case.json).
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const FILES = {
  "packages/sample/package.json": `{
  "name": "@reconwright/sample",
  "version": "0.0.0",
  "private": true,
  "license": "UNLICENSED",
  "type": "module",
  "exports": "./src/index.ts"
}
`,
  "packages/sample/src/index.ts": 'export { toCents } from "./cents.ts";\n',
  "packages/sample/src/cents.ts": `/** Whole cents from an amount such as "12.50". */
export function toCents(amount: string): number {
  const match = /^(\\d+)\\.(\\d\\d)$/.exec(amount);
  if (!match) throw new Error("not an amount");
  return Number(match[1]) * 100 + Number(match[2]);
}

/** Worked out while the file loads, so some changes to toCents() stop it from loading. */
export const LEAST = toCents("0.05");
`,
  "packages/sample/test/cents.test.ts": `import { expect, test } from "vitest";
import { toCents } from "../src/index.ts";

test("reads rand and cents", () => {
  expect(toCents("12.50")).toBe(1250);
});

test.each([
  ["0.00", 0],
  ["1.05", 105],
])("reads %s", (amount, cents) => {
  expect(toCents(amount)).toBe(cents);
});

test("refuses anything else", () => {
  expect(() => toCents("12.5")).toThrow("not an amount");
});
`,
  // The forms that a test may use, so that a rule that refuses one of them is noticed.
  "packages/sample/test/forms.test.ts": `import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { toCents } from "../src/index.ts";

interface Reader {
  read(test: string): number;
}
type Row = [test: string, expect: number];

describe("cents", () => {
  interface Part {
    value: number;
  }
  type Parts = Part[];
  class Whole implements Part {
    value = 5;
  }
  function parts(): number[] {
    const all: Parts = [new Whole()];
    return all.map((part) => part.value);
  }
  let cents = 0;
  beforeAll(() => {
    cents = 1;
  });
  beforeEach(() => {
    cents = toCents("0.05");
  });
  afterEach(() => {
    cents = 0;
  });
  afterAll(() => {
    cents = 1;
  });

  test("are whole", async () => {
    expect(cents).not.toBe(0.05);
    expect(parts()).toEqual([5]);
    await expect(Promise.resolve(cents)).resolves.toBe(5);
    await expect(Promise.resolve(cents)).resolves.not.toBe(0.05);
    await expect(Promise.reject(new Error("none"))).rejects.toThrow("none");
  });

  test("can be returned", () => expect(Promise.resolve(cents)).resolves.toBe(5));

  test(\`can have a name in backticks\`, function () {
    const known: (test: string) => number = toCents;
    const reader: Reader = { read: known };
    const row: Row = ["0.05", 5];
    return expect(Promise.resolve(reader.read(row[0]))).resolves.toBe(row[1]);
  });

  test("can check a function that would return a promise", () => {
    const later = (amount: string): number | Promise<number> => Promise.resolve(toCents(amount));
    expect(() => later("5")).toThrow("not an amount");
    expect({ later }).toHaveProperty("later");
    expect(toCents("0.05")).not.toBeInstanceOf(Promise);
    expect({ when: "exact", then: "post" }).toHaveProperty("then", "post");
  });

  test("can be cleaned up", () => {
    const row: { test: string; expect: number } = { test: "0.05", expect: 5 };
    let closed = 0;
    try {
      expect(toCents(row.test)).toBe(row.expect);
    } finally {
      closed += 1;
    }
    expect(closed).toBe(1);
  });

  describe.each([1, 2] as const satisfies number[])("%i times", (times) => {
    test("add up", () => {
      expect(cents * times).toBe(5 * times);
    });
  });
});
`,
  "apps/sample/package.json": `{
  "name": "@reconwright/sample-app",
  "version": "0.0.0",
  "private": true,
  "license": "UNLICENSED",
  "type": "module",
  "dependencies": { "@reconwright/sample": "workspace:*" }
}
`,
  "apps/sample/src/index.ts": `import { toCents } from "@reconwright/sample";

export const total = (amounts: string[]): number =>
  amounts.reduce((sum, amount) => sum + toCents(amount), 0);
`,
  // What an app may use of Node, for the same reason.
  "apps/sample/src/files.ts": `import { readFileSync } from "node:fs";
import { basename } from "node:path";

export const start = (file: string): string =>
  \`\${basename(file)}: \${readFileSync(file, "utf8").slice(0, 1)}\`;

export const print = (text: string, out: Pick<typeof process.stdout, "write">): void => {
  out.write(text);
  process.exitCode = 0;
};

type Run = (...process: string[]) => string;

class Program {
  readonly run: Run;
  constructor(run: Run) {
    this.run = run;
  }
}

export const program = (): string => new Program(basename).run(String(process.argv[0]));
`,
  "apps/sample/test/files.test.ts": `import { expect, test } from "vitest";
import { print, program, start } from "../src/files.ts";

test("reads a file", () => {
  expect(start("package.json")).toBe("package.json: {");
});

test("writes to a stream", () => {
  const shown: string[] = [];
  print("a", { write: (text: string) => shown.push(text) > 0 });
  expect(shown).toEqual(["a"]);
});

test("knows how it was started", () => {
  expect(program()).toMatch(/^node/);
});
`,
  "apps/sample/test/index.test.ts": `import { expect, test } from "vitest";
import { total } from "../src/index.ts";

test("adds the amounts", () => {
  expect(total(["12.50", "0.05"])).toBe(1255);
});
`,
};
for (const [file, text] of Object.entries(FILES)) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
// What pnpm does for "workspace:*".
mkdirSync("apps/sample/node_modules/@reconwright", { recursive: true });
symlinkSync(resolve("packages/sample"), "apps/sample/node_modules/@reconwright/sample", "junction");
